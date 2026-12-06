import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore'
import {
  ANA,
  JOAO,
  aluno,
  createEnv,
  exerciseData,
  exerciseStatsData,
  foodData,
  mealData,
  newProgram,
  newSession,
  personal,
  programData,
  seed,
  sessionData,
  supplementData,
} from './setup.js'

// Ids `praxis_*` são dos documentos que a migração da Praxis grava (scripts/migrate-praxis.mjs, Admin SDK).
// O app nunca cria um: o --undo apaga só esse prefixo e assim nunca alcança o que o app gravou.
// Depois de migrado, o documento é do dono como qualquer outro: o app edita e apaga.

let env

const migratedAt = Timestamp.fromDate(new Date('2026-07-11T01:58:27Z'))

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const at = { createdAt: migratedAt, updatedAt: migratedAt }
    await setDoc(doc(db, 'users', ANA, 'programs', 'praxis_p'), programData(ANA, { name: 'Push Pull Legs', ...at }))
    await setDoc(
      doc(db, 'users', ANA, 'sessions', 'praxis_s'),
      sessionData({ programId: 'praxis_p', dayId: 'praxis_d', status: 'done', finishedAt: migratedAt, durationSec: 2448, ...at }),
    )
    await setDoc(doc(db, 'users', ANA, 'exercises', 'praxis_e'), exerciseData(at))
    await setDoc(doc(db, 'users', ANA, 'foods', 'praxis_f'), foodData(at))
    await setDoc(doc(db, 'users', ANA, 'meals', 'praxis_m'), mealData(at))
    await setDoc(doc(db, 'users', ANA, 'supplements', 'praxis_regimen_creatina'), supplementData(at))
  })
})

afterAll(async () => {
  await env?.cleanup()
})

const ref = (db, collection, id, owner = ANA) => doc(db, 'users', owner, collection, id)

describe('prefixo praxis_ (migração da Praxis)', () => {
  test('o app não cria programa, sessão, exercício, alimento, refeição nem suplemento com id praxis_*', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(ref(db, 'programs', 'praxis_novo'), newProgram(ANA)))
    await assertFails(setDoc(ref(db, 'sessions', 'praxis_novo'), newSession()))
    await assertFails(setDoc(ref(db, 'exercises', 'praxis_novo'), exerciseData()))
    await assertFails(setDoc(ref(db, 'foods', 'praxis_novo'), foodData()))
    await assertFails(setDoc(ref(db, 'meals', 'praxis_novo'), mealData()))
    await assertFails(setDoc(ref(db, 'supplements', 'praxis_novo'), supplementData()))
    // O personal também não.
    await assertFails(setDoc(ref(personal(env, JOAO), 'programs', 'praxis_novo'), newProgram(JOAO)))
  })

  test('os mesmos documentos com id do app são aceitos', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(setDoc(ref(db, 'programs', 'p9'), newProgram(ANA)))
    const session = writeBatch(db)
    session.set(ref(db, 'sessions', 's9'), newSession({ activeLock: true }))
    session.set(doc(db, 'users', ANA, 'sessionLocks', 'active'), { sessionId: 's9' })
    await assertSucceeds(session.commit())
    await assertSucceeds(setDoc(ref(db, 'exercises', 'e9'), exerciseData()))
    await assertSucceeds(setDoc(ref(db, 'foods', 'bc-7891000100103'), foodData({ barcode: '7891000100103', source: 'off' })))
    await assertSucceeds(setDoc(ref(db, 'meals', 'm9'), mealData()))
    await assertSucceeds(setDoc(ref(db, 'supplements', 's9'), supplementData()))
    await assertSucceeds(setDoc(ref(personal(env, JOAO), 'programs', 'p10'), newProgram(JOAO, { active: false })))
  })

  test('migrado é do dono: o app edita e apaga', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(setDoc(ref(db, 'programs', 'praxis_p'), programData(ANA, { name: 'PPL (semana 2)', createdAt: migratedAt, updatedAt: serverTimestamp() })))
    await assertSucceeds(updateDoc(ref(db, 'sessions', 'praxis_s'), { durationSec: 3300, note: 'Ajustei a duração', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref(db, 'exercises', 'praxis_e'), { name: 'Remada na máquina nova', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref(db, 'foods', 'praxis_f'), { favorite: true, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref(db, 'meals', 'praxis_m'), { name: 'Café de sempre', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref(db, 'supplements', 'praxis_regimen_creatina'), { active: false, updatedAt: serverTimestamp() }))
    for (const [collection, id] of [
      ['programs', 'praxis_p'],
      ['sessions', 'praxis_s'],
      ['exercises', 'praxis_e'],
      ['foods', 'praxis_f'],
      ['meals', 'praxis_m'],
      ['supplements', 'praxis_regimen_creatina'],
    ]) {
      await assertSucceeds(deleteDoc(ref(db, collection, id)))
    }
  })

  test('apagado o migrado, regravar com o mesmo id é criar: negado (o --undo não volta pela fila do aparelho)', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(deleteDoc(ref(db, 'programs', 'praxis_p')))
    await assertFails(setDoc(ref(db, 'programs', 'praxis_p'), programData(ANA, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
  })

  test('resumo de exercício migrado (exerciseStats/praxis_*) segue gravável: o id é o do exercício', async () => {
    await assertSucceeds(setDoc(ref(aluno(env, ANA), 'exerciseStats', 'praxis_e'), exerciseStatsData({ name: 'Remada no aparelho da academia' })))
  })
})
