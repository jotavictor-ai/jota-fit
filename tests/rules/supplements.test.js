import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import {
  ANA,
  BETO,
  JOAO,
  PAULA,
  TODAY,
  YESTERDAY,
  aluno,
  createEnv,
  personal,
  seed,
  seedSupplements,
  supplementData,
  supplementDayData,
  supplementStatsData,
} from './setup.js'

// Fase 10: suplementos e remédios. Mesmo padrão dos outros dados do aluno: só o dono escreve, o personal com
// vínculo ativo lê, chaves fechadas, listas e textos com teto, datas do servidor. A marcação do dia e o resumo
// (stats/supplements) mudam por deltas no mesmo batch: nunca precisam ler antes, offline ou com dois aparelhos.

let env

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await seedSupplements(env)
})

afterAll(async () => {
  await env?.cleanup()
})

const itemRef = (db, id = 's1', owner = ANA) => doc(db, 'users', owner, 'supplements', id)
const dayRef = (db, date = TODAY, owner = ANA) => doc(db, 'users', owner, 'supplementDays', date)
const statsRef = (db, owner = ANA) => doc(db, 'users', owner, 'stats', 'supplements')

// Marcar e desmarcar como o app: merge só na chave do item (o dia) e no dia do mês do item (o resumo).
function markLikeApp(db, { owner = ANA, date = TODAY, itemId = 's1', taken = true } = {}) {
  const month = date.slice(0, 7)
  const day = date.slice(8, 10)
  const batch = writeBatch(db)
  batch.set(dayRef(db, date, owner), { date, taken: { [itemId]: taken ? { at: 1760536800000 } : deleteField() }, updatedAt: serverTimestamp() }, { merge: true })
  batch.set(statsRef(db, owner), { items: { [itemId]: { monthDays: { [month]: taken ? arrayUnion(day) : arrayRemove(day) } } }, updatedAt: serverTimestamp() }, { merge: true })
  return batch.commit()
}

// Mapa com `n` chaves (itens de um dia, itens do resumo).
const keyed = (n, value) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${i}`, value]))

async function pauseJoaoAndAna() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'coachLinks', `${JOAO}_${ANA}`), { status: 'paused' })
  })
}

describe('supplements: os itens do dono', () => {
  test('cadastra, lê, lista, edita e apaga o próprio item', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(setDoc(itemRef(db, 'novo'), supplementData({ name: 'Vitamina D', dose: '1 cápsula', order: 2 })))
    await assertSucceeds(getDoc(itemRef(db, 'novo')))
    const list = await assertSucceeds(getDocs(collection(db, 'users', ANA, 'supplements')))
    expect(list.size).toBe(3)
    await assertSucceeds(updateDoc(itemRef(db, 'novo'), { dose: '2 cápsulas', moment: 'almoco', updatedAt: serverTimestamp() }))
    await assertSucceeds(deleteDoc(itemRef(db, 'novo')))
  })

  test('chaves fechadas, todas presentes, createdAt e updatedAt do servidor', async () => {
    const ref = itemRef(aluno(env, ANA), 'novo')
    await assertFails(setDoc(ref, supplementData({ estoque: 30 })))
    await assertFails(setDoc(ref, supplementData({ updatedAt: Timestamp.now() })))
    await assertFails(setDoc(ref, supplementData({ createdAt: Timestamp.now() })))
    for (const key of ['kind', 'name', 'dose', 'moment', 'schedule', 'active', 'order', 'createdAt', 'updatedAt']) {
      const missing = supplementData()
      delete missing[key]
      await assertFails(setDoc(ref, missing))
    }
    // Editar não troca o createdAt nem aceita updatedAt do aparelho.
    const existing = itemRef(aluno(env, ANA))
    await assertFails(updateDoc(existing, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(existing, { dose: '3 g', updatedAt: Timestamp.now() }))
    await assertFails(updateDoc(existing, { dose: '3 g' }))
  })

  test('tipo e momento da lista; nome até 80, dose até 60 (pode ficar vazia), observação até 140', async () => {
    const ref = itemRef(aluno(env, ANA), 'novo')
    for (const bad of [
      { kind: 'vitamina' },
      { moment: 'madrugada' },
      { name: '' },
      { name: 'x'.repeat(81) },
      { name: 42 },
      { dose: 'x'.repeat(61) },
      { dose: 5 },
      { dose: null },
      { note: '' },
      { note: 'x'.repeat(141) },
      { active: 'sim' },
      { order: -1 },
      { order: 1.5 },
      { order: '1' },
      { order: 1000 },
    ]) {
      await assertFails(setDoc(ref, supplementData(bad)))
    }
    // Cada gravação válida num id novo: regravar o mesmo com createdAt novo seria editar a data de criação.
    const db = aluno(env, ANA)
    const noNote = supplementData({ kind: 'medicamento', dose: '', name: 'x'.repeat(80) })
    delete noNote.note
    await assertSucceeds(setDoc(itemRef(db, 'sem-nota'), noNote))
    await assertSucceeds(setDoc(itemRef(db, 'no-limite'), supplementData({ dose: 'x'.repeat(60), note: 'x'.repeat(140), moment: 'pos_treino', order: 999 })))
    for (const moment of ['acordar', 'manha', 'almoco', 'tarde', 'pre_treino', 'pos_treino', 'jantar', 'noite', 'livre']) {
      await assertSucceeds(setDoc(itemRef(db, `m-${moment}`), supplementData({ moment })))
    }
  })

  test('frequência: todo dia, quando precisar ou dias da semana (0 a 6, sem repetir, de 1 a 7)', async () => {
    const db = aluno(env, ANA)
    const ref = itemRef(db, 'novo')
    const valid = [{ type: 'diario' }, { type: 'quando_precisar' }, { type: 'dias', days: [0, 2, 4] }, { type: 'dias', days: [6] }, { type: 'dias', days: [0, 1, 2, 3, 4, 5, 6] }]
    for (const [index, schedule] of valid.entries()) {
      await assertSucceeds(setDoc(itemRef(db, `f${index}`), supplementData({ schedule })))
    }
    // Trocar a frequência de um item existente (update).
    await assertSucceeds(updateDoc(itemRef(db, 's1'), { schedule: { type: 'dias', days: [1, 3] }, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(itemRef(db, 's2'), { schedule: { type: 'diario' }, updatedAt: serverTimestamp() }))
    for (const schedule of [
      { type: 'semanal' },
      { type: 'dias' },
      { type: 'dias', days: [] },
      { type: 'dias', days: [7] },
      { type: 'dias', days: [-1] },
      { type: 'dias', days: [1, 1] },
      { type: 'dias', days: [0, 1, 2, 3, 4, 5, 6, 0] },
      { type: 'dias', days: '1,3' },
      { type: 'dias', days: ['1'] },
      { type: 'diario', days: [1] },
      { type: 'quando_precisar', vezes: 2 },
      'diario',
      {},
    ]) {
      await assertFails(setDoc(ref, supplementData({ schedule })))
    }
  })

  test('pausar e ativar mudam só o active; reordenar é update de order em batch', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(updateDoc(itemRef(db, 's1'), { active: false, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(itemRef(db, 's1'), { active: true, updatedAt: serverTimestamp() }))
    const batch = writeBatch(db)
    batch.update(itemRef(db, 's1'), { order: 1, updatedAt: serverTimestamp() })
    batch.update(itemRef(db, 's2'), { order: 0, updatedAt: serverTimestamp() })
    await assertSucceeds(batch.commit())
    expect((await getDoc(itemRef(db, 's2'))).data().order).toBe(0)
  })

  test('apagar o item tira a linha dele do resumo no mesmo batch; subcoleção dentro do item é negada', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(doc(db, 'users', ANA, 'supplements', 's1', 'estoque', 'x'), { caixas: 2 }))
    const batch = writeBatch(db)
    batch.delete(itemRef(db, 's1'))
    batch.set(statsRef(db), { items: { s1: deleteField() }, updatedAt: serverTimestamp() }, { merge: true })
    await assertSucceeds(batch.commit())
    expect((await getDoc(statsRef(db))).data().items).toEqual({})
  })
})

describe('supplementDays e stats/supplements: marcar no dia', () => {
  test('marca e desmarca como o app (dia + resumo no mesmo batch); o primeiro toque cria os dois', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(markLikeApp(db))
    await assertSucceeds(markLikeApp(db, { itemId: 's2' }))
    expect(Object.keys((await getDoc(dayRef(db))).data().taken).sort()).toEqual(['s1', 's2'])
    expect((await getDoc(statsRef(db))).data().items.s1.monthDays['2026-10']).toEqual(['14', '15'])
    await assertSucceeds(markLikeApp(db, { taken: false }))
    expect(Object.keys((await getDoc(dayRef(db))).data().taken)).toEqual(['s2'])
    expect((await getDoc(statsRef(db))).data().items.s1.monthDays['2026-10']).toEqual(['14'])
    // Aluno sem nada ainda: o primeiro toque cria o dia e o resumo.
    await assertSucceeds(markLikeApp(aluno(env, BETO), { owner: BETO }))
  })

  test('desmarcar (desfazer, outro aparelho) num dia que o servidor ainda não tem: o dia nasce sem marcação', async () => {
    const db = aluno(env, BETO)
    await assertSucceeds(markLikeApp(db, { owner: BETO, date: YESTERDAY, taken: false }))
    const day = (await getDoc(dayRef(db, YESTERDAY, BETO))).data()
    expect(day.date).toBe(YESTERDAY)
    expect(day.taken).toBeUndefined()
    // E marcar depois põe o mapa.
    await assertSucceeds(markLikeApp(db, { owner: BETO, date: YESTERDAY }))
    expect(Object.keys((await getDoc(dayRef(db, YESTERDAY, BETO))).data().taken)).toEqual(['s1'])
  })

  test('dia: chaves fechadas, date igual ao id, id YYYY-MM-DD, até 60 itens, updatedAt do servidor', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(setDoc(dayRef(db), supplementDayData(TODAY, { taken: keyed(60, { at: 1 }) })))
    await assertSucceeds(setDoc(dayRef(db), supplementDayData(TODAY, { taken: {} })))
    await assertFails(setDoc(dayRef(db), supplementDayData(TODAY, { taken: keyed(61, { at: 1 }) })))
    await assertFails(setDoc(dayRef(db), supplementDayData(TODAY, { taken: [{ id: 's1', at: 1 }] })))
    await assertFails(setDoc(dayRef(db), supplementDayData(TODAY, { humor: 'bem' })))
    await assertFails(setDoc(dayRef(db), supplementDayData(YESTERDAY)))
    await assertFails(setDoc(dayRef(db, 'hoje'), supplementDayData('hoje')))
    await assertFails(setDoc(dayRef(db), supplementDayData(TODAY, { updatedAt: Timestamp.now() })))
    for (const key of ['date', 'updatedAt']) {
      const missing = supplementDayData(TODAY)
      delete missing[key]
      await assertFails(setDoc(dayRef(db), missing))
    }
  })

  test('resumo: chaves fechadas, itens em mapa até 60, updatedAt do servidor; só o id supplements', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(setDoc(statsRef(db), supplementStatsData({ items: keyed(60, { monthDays: {} }) })))
    await assertSucceeds(setDoc(statsRef(db), supplementStatsData({ items: {} })))
    await assertFails(setDoc(statsRef(db), supplementStatsData({ items: keyed(61, { monthDays: {} }) })))
    await assertFails(setDoc(statsRef(db), supplementStatsData({ items: [] })))
    await assertFails(setDoc(statsRef(db), supplementStatsData({ adesao: 0.9 })))
    await assertFails(setDoc(statsRef(db), supplementStatsData({ updatedAt: Timestamp.now() })))
    await assertFails(setDoc(statsRef(db), { items: {} }))
    await assertFails(setDoc(doc(db, 'users', ANA, 'stats', 'suplementos'), supplementStatsData()))
  })

  test('quem ainda não tem resumo apaga um item: a linha sai e o resumo nasce vazio, sem travar o batch', async () => {
    const db = aluno(env, BETO)
    await assertSucceeds(setDoc(itemRef(db, 'b1', BETO), supplementData()))
    const batch = writeBatch(db)
    batch.delete(itemRef(db, 'b1', BETO))
    batch.set(statsRef(db, BETO), { items: { b1: deleteField() }, updatedAt: serverTimestamp() }, { merge: true })
    await assertSucceeds(batch.commit())
    expect((await getDoc(statsRef(db, BETO))).data().items).toBeUndefined()
  })

  test('dono apaga o dia; ninguém apaga o resumo; subcoleção dentro do dia é negada', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(doc(db, 'users', ANA, 'supplementDays', YESTERDAY, 'notas', 'x'), { texto: 'x' }))
    await assertSucceeds(deleteDoc(dayRef(db, YESTERDAY)))
    await assertFails(deleteDoc(statsRef(db)))
    await assertFails(deleteDoc(statsRef(personal(env, JOAO))))
  })
})

describe('personal e outros', () => {
  test('personal com vínculo ativo lê itens, dias e resumo, e não escreve nada', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(getDocs(collection(db, 'users', ANA, 'supplements')))
    await assertSucceeds(getDoc(itemRef(db, 's2')))
    await assertSucceeds(getDoc(dayRef(db, YESTERDAY)))
    await assertSucceeds(getDoc(statsRef(db)))
    await assertFails(setDoc(itemRef(db, 'dele'), supplementData()))
    await assertFails(updateDoc(itemRef(db, 's1'), { active: false, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(itemRef(db, 's1')))
    await assertFails(markLikeApp(db))
    await assertFails(setDoc(dayRef(db), supplementDayData(TODAY)))
    await assertFails(setDoc(statsRef(db), supplementStatsData()))
  })

  test('personal pausado, sem vínculo, outro aluno e anônimo não leem nem escrevem', async () => {
    const anon = env.unauthenticatedContext().firestore()
    for (const db of [personal(env, PAULA), aluno(env, BETO), anon]) {
      await assertFails(getDocs(collection(db, 'users', ANA, 'supplements')))
      await assertFails(getDoc(itemRef(db)))
      await assertFails(getDoc(dayRef(db, YESTERDAY)))
      await assertFails(getDoc(statsRef(db)))
    }
    await assertFails(setDoc(itemRef(aluno(env, BETO), 'invasor'), supplementData()))
    await assertFails(markLikeApp(aluno(env, BETO)))
    await pauseJoaoAndAna()
    await assertFails(getDoc(itemRef(personal(env, JOAO))))
    await assertFails(getDoc(statsRef(personal(env, JOAO))))
  })

  test('a regra genérica dos dados do aluno não abre supplements nem supplementDays', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(itemRef(db, 'livre'), { qualquer: 'coisa' }))
    await assertFails(setDoc(dayRef(db), { qualquer: 'coisa' }))
    await assertFails(setDoc(statsRef(db), { qualquer: 'coisa' }))
    await assertFails(setDoc(itemRef(personal(env, JOAO), 'livre'), { qualquer: 'coisa' }))
  })
})
