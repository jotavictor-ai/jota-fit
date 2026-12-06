import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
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
  aluno,
  createEnv,
  exerciseStatsData,
  finishPatch,
  newSession,
  personal,
  seed,
  seedTraining,
  sessionExercise,
  trainingStatsData,
} from './setup.js'

let env

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await seedTraining(env)
})

afterAll(async () => {
  await env?.cleanup()
})

const BENCH = 'barbell-bench-press'

function sessionRef(db, owner, id) {
  return doc(db, 'users', owner, 'sessions', id)
}

function lockRef(db, owner) {
  return doc(db, 'users', owner, 'sessionLocks', 'active')
}

function startSession(db, owner, id, overrides = {}) {
  const batch = writeBatch(db)
  batch.set(sessionRef(db, owner, id), newSession({ ...overrides, activeLock: true }))
  batch.set(lockRef(db, owner), { sessionId: id })
  return batch.commit()
}

function discardLockedSession(db, owner, id) {
  const batch = writeBatch(db)
  batch.update(sessionRef(db, owner, id), { status: 'discarded', updatedAt: serverTimestamp() })
  batch.delete(lockRef(db, owner))
  return batch.commit()
}

function statsRef(db, owner, id = 'training') {
  return doc(db, 'users', owner, 'stats', id)
}

function exerciseStatsRef(db, owner, id = BENCH) {
  return doc(db, 'users', owner, 'exerciseStats', id)
}

async function pauseJoaoAndAna() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'coachLinks', `${JOAO}_${ANA}`), { status: 'paused' })
  })
}

const progress = () => ({
  exercises: [sessionExercise({ sets: [{ type: 'work', weightKg: 42.5, reps: 8, done: true, doneAt: 1760522700000 }] })],
  totals: { volumeKg: 340, sets: 1, reps: 8, durationSec: 0 },
  updatedAt: serverTimestamp(),
})

describe('sessions: dono', () => {
  test('dois aparelhos não conseguem manter duas sessões ativas', async () => {
    await assertSucceeds(startSession(aluno(env, BETO), BETO, 'phone'))
    await assertFails(startSession(aluno(env, BETO), BETO, 'tablet'))
    await assertFails(setDoc(sessionRef(aluno(env, BETO), BETO, 'direct'), newSession()))
  })

  test('corrida entre aparelhos concede a trava a uma única sessão', async () => {
    const results = await Promise.allSettled([
      startSession(aluno(env, BETO), BETO, 'phone'),
      startSession(aluno(env, BETO), BETO, 'tablet'),
    ])
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected'])
    const lock = await getDoc(lockRef(aluno(env, BETO), BETO))
    expect(['phone', 'tablet']).toContain(lock.data().sessionId)
  })

  test('concluir libera a trava e permite o próximo início', async () => {
    const db = aluno(env, BETO)
    await assertSucceeds(startSession(db, BETO, 'phone'))
    await assertFails(deleteDoc(lockRef(db, BETO)))
    const batch = writeBatch(db)
    batch.update(sessionRef(db, BETO, 'phone'), finishPatch())
    batch.delete(lockRef(db, BETO))
    await assertSucceeds(batch.commit())
    await assertSucceeds(startSession(db, BETO, 'tablet'))
  })

  test('outro aparelho pode descartar a sessão ativa e iniciar a próxima', async () => {
    const phone = aluno(env, BETO)
    const tablet = aluno(env, BETO)
    await assertSucceeds(startSession(phone, BETO, 'phone'))
    const active = await assertSucceeds(getDoc(sessionRef(tablet, BETO, 'phone')))
    expect(active.data().status).toBe('active')
    expect(active.data().activeLock).toBe(true)
    await assertSucceeds(discardLockedSession(tablet, BETO, 'phone'))
    await assertSucceeds(startSession(tablet, BETO, 'tablet'))
  })

  test('aluno começa a sessão ativa e grava o progresso das séries', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(startSession(db, ANA, 's2', { dayId: 'd2', dayName: 'Treino B' }))
    await assertSucceeds(updateDoc(sessionRef(db, ANA, 's2'), progress()))
    await assertSucceeds(discardLockedSession(db, ANA, 's2'))
    await assertSucceeds(startSession(db, ANA, 's3', { retro: true, date: '2026-10-14', note: 'Sem o cronômetro' }))
  })

  test('sessão nasce ativa: criar já concluída ou descartada falha', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(sessionRef(db, ANA, 's2'), newSession({ ...finishPatch(), createdAt: serverTimestamp() })))
    await assertFails(setDoc(sessionRef(db, ANA, 's2'), newSession({ status: 'discarded' })))
  })

  test('status vai de active para done ou discarded e não volta', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(updateDoc(sessionRef(db, ANA, 's1'), finishPatch()))
    await assertFails(updateDoc(sessionRef(db, ANA, 's1'), { status: 'active', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(sessionRef(db, ANA, 's1'), { status: 'discarded', updatedAt: serverTimestamp() }))
    await assertSucceeds(startSession(db, ANA, 's2'))
    await assertSucceeds(discardLockedSession(db, ANA, 's2'))
    await assertFails(updateDoc(sessionRef(db, ANA, 's2'), { status: 'active', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(sessionRef(db, ANA, 's2'), { status: 'done', ...finishPatch({ status: 'done' }) }))
  })

  test('sessão concluída pode ser editada sem mudar de status', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(updateDoc(sessionRef(db, ANA, 's0'), { ...progress(), durationSec: 3300, note: 'Ajustei a carga' }))
  })

  test('status fora da lista e concluir sem finishedAt falham', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(sessionRef(db, ANA, 's2'), newSession({ status: 'paused' })))
    await assertFails(updateDoc(sessionRef(db, ANA, 's1'), { status: 'paused', updatedAt: serverTimestamp() }))
    const withoutEnd = finishPatch()
    delete withoutEnd.finishedAt
    await assertFails(updateDoc(sessionRef(db, ANA, 's1'), withoutEnd))
  })

  test('chaves estranhas e campos faltando são recusados', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(sessionRef(db, ANA, 's2'), newSession({ xp: 500 })))
    await assertFails(updateDoc(sessionRef(db, ANA, 's1'), { ranking: 1, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(sessionRef(db, ANA, 's1'), { totals: { volumeKg: 1, sets: 1, reps: 1, durationSec: 0, calorias: 900 }, updatedAt: serverTimestamp() }))
    const missing = newSession()
    delete missing.dayName
    await assertFails(setDoc(sessionRef(db, ANA, 's3'), missing))
  })

  test('no máximo 40 exercícios, em lista', async () => {
    const db = aluno(env, ANA)
    const many = (n) => Array.from({ length: n }, (_, i) => sessionExercise({ itemId: `i${i}`, sets: [] }))
    await assertSucceeds(startSession(db, ANA, 's2', { exercises: many(40) }))
    await assertFails(setDoc(sessionRef(db, ANA, 's3'), newSession({ exercises: many(41) })))
    await assertFails(setDoc(sessionRef(db, ANA, 's3'), newSession({ exercises: { a: sessionExercise() } })))
  })

  test('datas: updatedAt do servidor, date YYYY-MM-DD, startedAt timestamp, retro booleano', async () => {
    const db = aluno(env, ANA)
    await assertFails(updateDoc(sessionRef(db, ANA, 's1'), { ...progress(), updatedAt: Timestamp.now() }))
    await assertFails(setDoc(sessionRef(db, ANA, 's2'), newSession({ date: '15/10/2026' })))
    await assertFails(setDoc(sessionRef(db, ANA, 's2'), newSession({ startedAt: '2026-10-15T10:00' })))
    await assertFails(setDoc(sessionRef(db, ANA, 's2'), newSession({ retro: 'sim' })))
    await assertFails(setDoc(sessionRef(db, ANA, 's2'), newSession({ createdAt: Timestamp.now() })))
  })

  test('programa, dia, data, início e createdAt não mudam depois de criados', async () => {
    const ref = sessionRef(aluno(env, ANA), ANA, 's1')
    for (const patch of [{ date: '2026-10-01' }, { dayId: 'd9' }, { programId: 'p9' }, { retro: true }, { startedAt: Timestamp.now() }, { createdAt: Timestamp.now() }]) {
      await assertFails(updateDoc(ref, { ...patch, updatedAt: serverTimestamp() }))
    }
  })

  test('consultas do app: sessão ativa e histórico por data, sem índice composto', async () => {
    const sessions = collection(aluno(env, ANA), 'users', ANA, 'sessions')
    await assertSucceeds(getDocs(query(sessions, where('status', '==', 'active'), limit(1))))
    await assertSucceeds(getDocs(query(sessions, orderBy('date', 'desc'), limit(20))))
  })

  test('dono apaga a sessão; subcoleção dentro da sessão é negada', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(doc(db, 'users', ANA, 'sessions', 's0', 'sets', 'x'), { reps: 10 }))
    await assertSucceeds(deleteDoc(sessionRef(db, ANA, 's0')))
  })
})

describe('sessions: personal e outros', () => {
  test('personal com vínculo ativo lê as sessões do aluno, mas não escreve', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(getDoc(sessionRef(db, ANA, 's0')))
    await assertSucceeds(getDocs(query(collection(db, 'users', ANA, 'sessions'), orderBy('date', 'desc'), limit(20))))
    await assertFails(setDoc(sessionRef(db, ANA, 's2'), newSession()))
    await assertFails(updateDoc(sessionRef(db, ANA, 's1'), progress()))
    await assertFails(updateDoc(sessionRef(db, ANA, 's1'), finishPatch()))
    await assertFails(deleteDoc(sessionRef(db, ANA, 's0')))
  })

  test('personal pausado ou sem vínculo não lê', async () => {
    await assertFails(getDoc(sessionRef(personal(env, PAULA), ANA, 's0')))
    await assertFails(getDoc(statsRef(personal(env, PAULA), ANA)))
    await pauseJoaoAndAna()
    await assertFails(getDoc(sessionRef(personal(env, JOAO), ANA, 's0')))
    await assertFails(getDoc(exerciseStatsRef(personal(env, JOAO), ANA)))
  })

  test('outro aluno e anônimo não leem nem escrevem', async () => {
    const db = aluno(env, BETO)
    await assertFails(getDoc(sessionRef(db, ANA, 's0')))
    await assertFails(getDocs(query(collection(db, 'users', ANA, 'sessions'), where('status', '==', 'active'), limit(1))))
    await assertFails(setDoc(sessionRef(db, ANA, 's9'), newSession()))
    await assertFails(getDoc(statsRef(db, ANA)))
    await assertFails(getDoc(exerciseStatsRef(db, ANA)))
    const anon = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(sessionRef(anon, ANA, 's0')))
    await assertFails(getDoc(statsRef(anon, ANA)))
  })
})

describe('exerciseStats', () => {
  test('dono grava e lê; personal ativo lê e não escreve', async () => {
    await assertSucceeds(setDoc(exerciseStatsRef(aluno(env, ANA), ANA, 'dumbbell-fly'), exerciseStatsData({ name: 'Crucifixo com halteres' })))
    await assertSucceeds(getDoc(exerciseStatsRef(aluno(env, ANA), ANA)))
    await assertSucceeds(getDoc(exerciseStatsRef(personal(env, JOAO), ANA)))
    await assertFails(setDoc(exerciseStatsRef(personal(env, JOAO), ANA), exerciseStatsData()))
    await assertFails(setDoc(exerciseStatsRef(aluno(env, BETO), ANA), exerciseStatsData()))
    await assertSucceeds(deleteDoc(exerciseStatsRef(aluno(env, ANA), ANA)))
  })

  test('formato: chaves fechadas, history até 60, updatedAt do servidor', async () => {
    const ref = exerciseStatsRef(aluno(env, ANA), ANA)
    const entry = exerciseStatsData().history[0]
    const history = (n) => Array.from({ length: n }, (_, i) => ({ ...entry, sessionId: `s${i}` }))
    await assertSucceeds(setDoc(ref, exerciseStatsData({ history: history(60), count: 75 })))
    await assertFails(setDoc(ref, exerciseStatsData({ history: history(61), count: 75 })))
    await assertFails(setDoc(ref, exerciseStatsData({ gifUrl: 'https://x/y.gif' })))
    await assertFails(setDoc(ref, exerciseStatsData({ updatedAt: Timestamp.now() })))
    await assertFails(setDoc(ref, exerciseStatsData({ count: 0 })))
    const missing = exerciseStatsData()
    delete missing.best
    await assertFails(setDoc(ref, missing))
  })
})

describe('stats/training', () => {
  test('dono grava e lê; personal ativo lê e não escreve; outro aluno não', async () => {
    await assertSucceeds(setDoc(statsRef(aluno(env, ANA), ANA), trainingStatsData({ totalSessions: 2 })))
    await assertSucceeds(getDoc(statsRef(personal(env, JOAO), ANA)))
    await assertFails(setDoc(statsRef(personal(env, JOAO), ANA), trainingStatsData()))
    await assertFails(setDoc(statsRef(aluno(env, BETO), ANA), trainingStatsData()))
    await assertFails(deleteDoc(statsRef(aluno(env, ANA), ANA)))
  })

  test('só o documento training, chaves fechadas, calendário até 12 meses, updatedAt do servidor', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(statsRef(db, ANA, 'outro'), trainingStatsData()))
    await assertFails(setDoc(statsRef(db, ANA), trainingStatsData({ xp: 10 })))
    await assertFails(setDoc(statsRef(db, ANA), trainingStatsData({ updatedAt: Timestamp.now() })))
    await assertFails(setDoc(statsRef(db, ANA), trainingStatsData({ weekKey: 'semana 42' })))
    await assertFails(setDoc(statsRef(db, ANA), trainingStatsData({ lastSession: { id: 's0', hack: true } })))
    const months = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-${String(i + 1).padStart(2, '0')}`, ['01']]))
    await assertSucceeds(setDoc(statsRef(db, ANA), trainingStatsData({ calendar: { ...months(11), '2025-12': ['31'] } })))
    await assertFails(setDoc(statsRef(db, ANA), trainingStatsData({ calendar: { ...months(12), '2025-12': ['31'] } })))
    await assertSucceeds(setDoc(statsRef(db, ANA), trainingStatsData({ lastSession: null, totalSessions: 0, recent: [] })))
  })
})

describe('conclusão e regra genérica', () => {
  test('concluir grava sessão, exerciseStats e stats num batch só; o personal não faz o mesmo', async () => {
    const batchFor = (db) => {
      const batch = writeBatch(db)
      batch.update(sessionRef(db, ANA, 's1'), finishPatch())
      batch.set(exerciseStatsRef(db, ANA), exerciseStatsData({ count: 2 }))
      batch.set(statsRef(db, ANA), trainingStatsData({ totalSessions: 2 }))
      return batch.commit()
    }
    await assertFails(batchFor(personal(env, JOAO)))
    await assertSucceeds(batchFor(aluno(env, ANA)))
  })

  test('a regra genérica dos dados do aluno não abre sessions, exerciseStats e stats', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(sessionRef(db, ANA, 'livre'), { qualquer: 'coisa' }))
    await assertFails(setDoc(exerciseStatsRef(db, ANA, 'livre'), { qualquer: 'coisa' }))
    await assertFails(setDoc(statsRef(db, ANA), { qualquer: 'coisa' }))
    await assertFails(setDoc(doc(db, 'users', ANA, 'stats', 'training', 'semanas', 'w42'), { sessoes: 3 }))
  })
})
