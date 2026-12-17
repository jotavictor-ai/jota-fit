import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, setDoc, writeBatch } from 'firebase/firestore'
import { ANA, aluno, createEnv, newProgram, newSession, seed, sessionExercise } from './setup.js'

let env
beforeAll(async () => { env = await createEnv() })
beforeEach(async () => { await env.clearFirestore(); await seed(env) })
afterAll(async () => { await env?.cleanup() })

const path = (db, ...parts) => doc(db, 'users', ANA, ...parts)

describe('regras de treino: plan e block opcionais', () => {
  test('aceita programa v2 com plan válido e itens com cada block permitido', async () => {
    const db = aluno(env, ANA)
    const program = newProgram(ANA, { plan: 'corpo-inteiro-3x' })
    const day = program.days[0]
    const item = day.items[0]
    const batch = writeBatch(db)
    batch.set(path(db, 'programs', 'pBlocks'), { ...program, days: [], dayCount: 1, schemaVersion: 2 })
    batch.set(path(db, 'programs', 'pBlocks', 'days', '00'), { ...day, items: [], itemCount: 4, schemaVersion: 2 })
    for (const [index, block] of ['skill', 'forca', 'musculo', 'core'].entries()) {
      batch.set(path(db, 'programs', 'pBlocks', 'days', '00', 'items', `0${index}`), { ...item, id: `i${index}`, block })
    }
    await assertSucceeds(batch.commit())
  })

  test('aceita programa e item v2 sem plan e sem block (compatibilidade com programas antigos)', async () => {
    const db = aluno(env, ANA)
    const program = newProgram(ANA)
    const day = program.days[0]
    const item = day.items[0]
    const batch = writeBatch(db)
    batch.set(path(db, 'programs', 'pLegacy'), { ...program, days: [], dayCount: 1, schemaVersion: 2 })
    batch.set(path(db, 'programs', 'pLegacy', 'days', '00'), { ...day, items: [], itemCount: 1, schemaVersion: 2 })
    batch.set(path(db, 'programs', 'pLegacy', 'days', '00', 'items', '00'), item)
    await assertSucceeds(batch.commit())
  })

  test('recusa plan vazio, longo demais ou fora do tipo string', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(path(db, 'programs', 'pBad1'), newProgram(ANA, { plan: '', days: [], schemaVersion: 2 })))
    await assertFails(setDoc(path(db, 'programs', 'pBad2'), newProgram(ANA, { plan: 'x'.repeat(41), days: [], schemaVersion: 2 })))
    await assertFails(setDoc(path(db, 'programs', 'pBad3'), newProgram(ANA, { plan: 3, days: [], schemaVersion: 2 })))
    await assertFails(setDoc(path(db, 'programs', 'pBad4'), newProgram(ANA, { plan: null, days: [], schemaVersion: 2 })))
  })

  test('recusa block inválido no item do programa', async () => {
    const db = aluno(env, ANA)
    const program = newProgram(ANA)
    const day = program.days[0]
    const item = day.items[0]
    const setup = writeBatch(db)
    setup.set(path(db, 'programs', 'pItemBad'), { ...program, days: [], dayCount: 1, schemaVersion: 2 })
    setup.set(path(db, 'programs', 'pItemBad', 'days', '00'), { ...day, items: [], itemCount: 1, schemaVersion: 2 })
    await assertSucceeds(setup.commit())
    for (const bad of ['cardio', 'aquecimento', 'SKILL', '', null, 1]) {
      await assertFails(setDoc(path(db, 'programs', 'pItemBad', 'days', '00', 'items', '00'), { ...item, block: bad }))
    }
  })

  test('aceita exercício de sessão v2 com cada block permitido e sem block', async () => {
    const db = aluno(env, ANA)
    const ex = sessionExercise()
    const batch = writeBatch(db)
    batch.set(path(db, 'sessions', 'sBlocks'), newSession({ exercises: [], exerciseCount: 5, schemaVersion: 2, activeLock: true }))
    batch.set(path(db, 'sessionLocks', 'active'), { sessionId: 'sBlocks' })
    for (const [index, block] of ['skill', 'forca', 'musculo', 'core'].entries()) {
      batch.set(path(db, 'sessions', 'sBlocks', 'exercises', `0${index}`), { ...ex, itemId: `i${index}`, sets: [], setCount: 0, schemaVersion: 2, block })
    }
    batch.set(path(db, 'sessions', 'sBlocks', 'exercises', '04'), { ...ex, itemId: 'i4', sets: [], setCount: 0, schemaVersion: 2 })
    await assertSucceeds(batch.commit())
  })

  test('recusa block inválido no exercício da sessão', async () => {
    const db = aluno(env, ANA)
    const ex = sessionExercise()
    for (const bad of ['cardio', 'mobilidade', '', null, 42]) {
      await assertFails(setDoc(path(db, 'sessions', 'sBad', 'exercises', '00'), { ...ex, sets: [], setCount: 0, schemaVersion: 2, block: bad }))
    }
  })
})
