import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import {
  ANA,
  BETO,
  JOAO,
  PAULA,
  TODAY,
  aluno,
  bucketData,
  createEnv,
  exerciseStatsData,
  finishPatch,
  foodItem,
  goalSnapshot,
  nutritionEntry,
  nutritionStatsData,
  personal,
  reportsStatsData,
  seed,
  seedReports,
  seedTraining,
  trainingStatsData,
} from './setup.js'

// Fase 5: agregados dos relatórios e do painel do personal. Mesmo padrão dos outros resumos: só o dono
// escreve, o personal com vínculo ativo lê, chaves fechadas, tetos de tamanho e updatedAt do servidor.

let env

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await seedTraining(env)
  await seedReports(env)
})

afterAll(async () => {
  await env?.cleanup()
})

const statsRef = (db, owner, id) => doc(db, 'users', owner, 'stats', id)
const reportsRef = (db, owner = ANA) => statsRef(db, owner, 'reports')
const nutritionRef = (db, owner = ANA) => statsRef(db, owner, 'nutrition')

async function pauseJoaoAndAna() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'coachLinks', `${JOAO}_${ANA}`), { status: 'paused' })
  })
}

// Mapa com `n` chaves geradas (semanas, meses, dias).
const keyed = (n, key, value) => Object.fromEntries(Array.from({ length: n }, (_, i) => [key(i), value]))
const weekKey = (i) => `${2025 + Math.floor(i / 52)}-W${String((i % 52) + 1).padStart(2, '0')}`
const monthKey = (i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
const dateKey = (i) => {
  const date = new Date(Date.UTC(2026, 0, 1) + i * 86_400_000)
  return date.toISOString().slice(0, 10)
}

describe('stats/reports (relatórios do treino)', () => {
  test('dono grava e lê; personal ativo lê e não escreve; outro aluno e personal sem vínculo não', async () => {
    await assertSucceeds(setDoc(reportsRef(aluno(env, ANA)), reportsStatsData({ total: bucketData({ sessions: 2 }) })))
    await assertSucceeds(getDoc(reportsRef(aluno(env, ANA))))
    await assertSucceeds(getDoc(reportsRef(personal(env, JOAO))))
    await assertFails(setDoc(reportsRef(personal(env, JOAO)), reportsStatsData()))
    await assertFails(getDoc(reportsRef(aluno(env, BETO))))
    await assertFails(setDoc(reportsRef(aluno(env, BETO)), reportsStatsData()))
    await assertFails(getDoc(reportsRef(personal(env, PAULA))))
    await assertFails(getDoc(reportsRef(env.unauthenticatedContext().firestore())))
  })

  test('personal pausado deixa de ler os relatórios', async () => {
    await pauseJoaoAndAna()
    await assertFails(getDoc(reportsRef(personal(env, JOAO))))
  })

  test('chaves fechadas, todas presentes e updatedAt do servidor', async () => {
    const ref = reportsRef(aluno(env, ANA))
    await assertFails(setDoc(ref, reportsStatsData({ ranking: 1 })))
    await assertFails(setDoc(ref, reportsStatsData({ updatedAt: Timestamp.now() })))
    for (const key of ['weeks', 'months', 'total', 'days', 'records']) {
      const missing = reportsStatsData()
      delete missing[key]
      await assertFails(setDoc(ref, missing))
    }
    await assertFails(setDoc(ref, reportsStatsData({ weeks: [bucketData()] })))
    await assertFails(setDoc(ref, reportsStatsData({ records: { r1: 1 } })))
    // Começo do zero (aluno novo): tudo vazio é válido.
    await assertSucceeds(setDoc(ref, reportsStatsData({ weeks: {}, months: {}, days: {}, records: [], total: bucketData({ sessions: 0, volumeKg: 0, sets: 0, durationSec: 0, timed: 0, muscles: {}, direct: {} }) })))
  })

  test('tetos: 53 semanas, 12 meses, 372 dias e 30 recordes', async () => {
    const ref = reportsRef(aluno(env, ANA))
    const record = { sessionId: 's0', date: '2026-10-08', exerciseId: 'barbell-bench-press', name: 'Supino', kind: 'weight', value: 42.5, before: 40 }
    await assertSucceeds(
      setDoc(
        ref,
        reportsStatsData({
          weeks: keyed(53, weekKey, bucketData()),
          months: keyed(12, monthKey, bucketData()),
          days: keyed(372, dateKey, [{ id: 's0', name: 'Treino A' }]),
          records: Array.from({ length: 30 }, () => record),
        }),
      ),
    )
    await assertFails(setDoc(ref, reportsStatsData({ weeks: keyed(54, weekKey, bucketData()) })))
    await assertFails(setDoc(ref, reportsStatsData({ months: keyed(13, monthKey, bucketData()) })))
    await assertFails(setDoc(ref, reportsStatsData({ days: keyed(373, dateKey, []) })))
    await assertFails(setDoc(ref, reportsStatsData({ records: Array.from({ length: 31 }, () => record) })))
  })

  test('total: contadores inteiros e não negativos, cronometradas ≤ sessões, chaves fechadas, até 18 músculos (todas e diretas)', async () => {
    const ref = reportsRef(aluno(env, ANA))
    for (const bad of [
      { sessions: -1 },
      { sessions: 1.5 },
      { sets: -2 },
      { volumeKg: -10 },
      { volumeKg: '400' },
      { durationSec: -1 },
      { timed: 2 },
      { prs: -1 },
      { muscles: ['chest'] },
      { muscles: keyed(19, (i) => `m${i}`, 1) },
      { direct: ['chest'] },
      { direct: keyed(19, (i) => `m${i}`, 1) },
      { xp: 10 },
    ]) {
      await assertFails(setDoc(ref, reportsStatsData({ total: bucketData(bad) })))
    }
    for (const key of ['prs', 'direct']) {
      const missing = bucketData()
      delete missing[key]
      await assertFails(setDoc(ref, reportsStatsData({ total: missing })))
    }
    await assertSucceeds(setDoc(ref, reportsStatsData({ total: bucketData({ sessions: 3, timed: 2, volumeKg: 1520.5, durationSec: 7000, muscles: keyed(18, (i) => `m${i}`, 1.5) }) })))
  })

  test('concluir grava sessão, exerciseStats, stats/training e stats/reports num batch só; o personal não', async () => {
    const batchFor = (db) => {
      const batch = writeBatch(db)
      batch.update(doc(db, 'users', ANA, 'sessions', 's1'), finishPatch())
      batch.set(doc(db, 'users', ANA, 'exerciseStats', 'barbell-bench-press'), exerciseStatsData({ count: 2 }))
      batch.set(statsRef(db, ANA, 'training'), trainingStatsData({ totalSessions: 2 }))
      batch.set(reportsRef(db), reportsStatsData({ total: bucketData({ sessions: 2, timed: 2 }) }))
      return batch.commit()
    }
    await assertFails(batchFor(personal(env, JOAO)))
    await assertSucceeds(batchFor(aluno(env, ANA)))
    expect((await getDoc(reportsRef(aluno(env, ANA)))).data().total.sessions).toBe(2)
  })

  test('ninguém apaga; outro id em stats e subcoleção dentro do resumo são negados', async () => {
    await assertFails(deleteDoc(reportsRef(aluno(env, ANA))))
    await assertFails(deleteDoc(reportsRef(personal(env, JOAO))))
    await assertFails(setDoc(statsRef(aluno(env, ANA), ANA, 'relatorios'), reportsStatsData()))
    await assertFails(setDoc(doc(aluno(env, ANA), 'users', ANA, 'stats', 'reports', 'semanas', 'w42'), { sessoes: 3 }))
  })
})

describe('stats/nutrition (aderência da dieta)', () => {
  // Como o app lança: o dia de comida por deltas e, no mesmo batch, a entrada do dia no resumo (merge),
  // tirando os dias que saíram da janela de 120 dias.
  function logLikeApp(db, owner = ANA) {
    const item = foodItem()
    const batch = writeBatch(db)
    batch.set(
      doc(db, 'users', owner, 'foodDays', TODAY),
      {
        date: TODAY,
        items: arrayUnion(item),
        waterMl: increment(0),
        totals: { kcal: increment(item.kcal), proteinG: increment(item.proteinG), carbsG: increment(item.carbsG), fatG: increment(item.fatG), fiberG: increment(item.fiberG) },
        goalSnapshot: goalSnapshot(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )
    batch.set(
      nutritionRef(db, owner),
      { days: { [TODAY]: nutritionEntry({ kcal: 148, proteinG: 12.6, inTarget: false }), '2026-06-01': deleteField() }, updatedAt: serverTimestamp() },
      { merge: true },
    )
    return batch.commit()
  }

  test('lançar como o app: dia de comida e entrada do resumo no mesmo batch; dia esvaziado sai do resumo', async () => {
    const db = aluno(env, ANA)
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(nutritionRef(ctx.firestore()), nutritionStatsData({ days: { '2026-06-01': nutritionEntry(), '2026-10-14': nutritionEntry() }, updatedAt: Timestamp.now() }))
      // JF-07 passo 4: o lançamento v1 deste teste só vale sobre dia legado (o cliente não cria mais dia v1).
      const empty = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
      for (const owner of [ANA, BETO]) await setDoc(doc(ctx.firestore(), 'users', owner, 'foodDays', TODAY), { date: TODAY, items: [], waterMl: 0, totals: empty, updatedAt: Timestamp.now() })
    })
    await assertSucceeds(logLikeApp(db))
    const after = (await getDoc(nutritionRef(db))).data()
    expect(Object.keys(after.days).sort()).toEqual(['2026-10-14', TODAY])
    expect(after.days[TODAY]).toMatchObject({ kcal: 148, inTarget: false })
    await assertSucceeds(setDoc(nutritionRef(db), { days: { [TODAY]: deleteField() }, updatedAt: serverTimestamp() }, { merge: true }))
    // Aluno novo: o primeiro lançamento cria o resumo.
    await assertSucceeds(logLikeApp(aluno(env, BETO), BETO))
  })

  test('personal ativo lê; não escreve; pausado, sem vínculo, outro aluno e anônimo não leem', async () => {
    await assertSucceeds(getDoc(nutritionRef(personal(env, JOAO))))
    await assertFails(setDoc(nutritionRef(personal(env, JOAO)), nutritionStatsData()))
    await assertFails(logLikeApp(personal(env, JOAO)))
    await assertFails(getDoc(nutritionRef(personal(env, PAULA))))
    await assertFails(getDoc(nutritionRef(aluno(env, BETO))))
    await assertFails(setDoc(nutritionRef(aluno(env, BETO)), nutritionStatsData()))
    await assertFails(getDoc(nutritionRef(env.unauthenticatedContext().firestore())))
    await pauseJoaoAndAna()
    await assertFails(getDoc(nutritionRef(personal(env, JOAO))))
  })

  test('chaves fechadas, dias em mapa até 130, updatedAt do servidor', async () => {
    const ref = nutritionRef(aluno(env, ANA))
    await assertSucceeds(setDoc(ref, nutritionStatsData({ days: keyed(130, dateKey, nutritionEntry()) })))
    await assertFails(setDoc(ref, nutritionStatsData({ days: keyed(131, dateKey, nutritionEntry()) })))
    await assertFails(setDoc(ref, nutritionStatsData({ days: [nutritionEntry()] })))
    await assertFails(setDoc(ref, nutritionStatsData({ aderencia: 0.8 })))
    await assertFails(setDoc(ref, nutritionStatsData({ updatedAt: Timestamp.now() })))
    await assertFails(setDoc(ref, { updatedAt: serverTimestamp() }))
    await assertSucceeds(setDoc(ref, nutritionStatsData({ days: {} })))
  })

  test('ninguém apaga o resumo da dieta; regra genérica não abre subcoleção', async () => {
    await assertFails(deleteDoc(nutritionRef(aluno(env, ANA))))
    await assertFails(setDoc(doc(aluno(env, ANA), 'users', ANA, 'stats', 'nutrition', 'dias', TODAY), nutritionEntry()))
  })
})

describe('stats/training: programas (ciclos e dias por semana)', () => {
  test('programs é opcional (documento antigo segue valendo) e, quando vem, é mapa de até 5 programas', async () => {
    const ref = statsRef(aluno(env, ANA), ANA, 'training')
    const program = { days: 3, counts: { d1: 4, d2: 4, d3: 3 }, since: '2026-09-21', last: '2026-10-14' }
    await assertSucceeds(setDoc(ref, trainingStatsData()))
    await assertSucceeds(setDoc(ref, trainingStatsData({ programs: { p1: program } })))
    await assertSucceeds(setDoc(ref, trainingStatsData({ programs: keyed(5, (i) => `p${i}`, program) })))
    await assertFails(setDoc(ref, trainingStatsData({ programs: keyed(6, (i) => `p${i}`, program) })))
    await assertFails(setDoc(ref, trainingStatsData({ programs: [program] })))
  })
})

describe('painel do personal', () => {
  test('1 query de coachLinks + stats/training e stats/nutrition de cada aluno ativo; nada de sessões', async () => {
    const db = personal(env, JOAO)
    const links = await assertSucceeds(getDocs(query(collection(db, 'coachLinks'), where('personalUid', '==', JOAO))))
    const active = links.docs.map((snap) => snap.data()).filter((link) => link.status === 'active')
    expect(active.map((link) => link.alunoId)).toEqual([ANA])
    for (const link of active) {
      await assertSucceeds(getDoc(statsRef(db, link.alunoId, 'training')))
      await assertSucceeds(getDoc(nutritionRef(db, link.alunoId)))
    }
    // Aluno de outro personal: nem o resumo.
    await assertFails(getDoc(statsRef(db, BETO, 'training')))
    await assertFails(getDoc(nutritionRef(db, BETO)))
  })
})
