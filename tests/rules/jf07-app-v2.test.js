import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { getActiveProgram, saveProgram } from '../../src/lib/program/programs'
import { swapExercise } from '../../src/lib/training/session'
import { commitFinishedSession, createSessionDoc, getSession, saveSessionProgress } from '../../src/lib/training/store'
import { addToDayDoc, getFoodDay } from '../../src/lib/food/store'
import { ANA, JOAO, aluno, createEnv, foodDayData, foodItem, newSession, personal, programData, seed } from './setup.js'

const state = vi.hoisted(() => ({ db: null }))
vi.mock('@/lib/firebase', () => ({ get db() { return state.db } }))
let env
beforeAll(async () => { env = await createEnv() })
beforeEach(async () => { await env.clearFirestore(); await seed(env) })
afterAll(async () => { await env?.cleanup() })

test('app grava programa v2 e troca o ponteiro sem depender das flags legadas', async () => {
  state.db = personal(env, JOAO)
  const { commit } = saveProgram({ ownerUid: ANA, programId: 'v2p', program: programData(JOAO), isNew: true, author: { uid: JOAO, name: JOAO } })
  await commit
  expect((await getDoc(doc(state.db, 'users', ANA))).data().activeProgramId).toBe('v2p')
  const program = await getActiveProgram(ANA)
  expect(program.days[0].items).toHaveLength(1)
  expect(program.active).toBeUndefined()
})

test('app grava sessão v2 e a lê com séries', async () => {
  state.db = aluno(env, ANA)
  const session = { ...newSession(), startedAt: Date.now() }
  await createSessionDoc(ANA, 'v2s', session)
  const active = await getSession(ANA, 'v2s')
  expect(active.exercises[0].sets).toHaveLength(3)
  await commitFinishedSession(ANA, { ...active, status: 'done', finishedAt: Date.now() }, { exerciseStats: {} }, { releaseLock: true })
  expect((await getSession(ANA, 'v2s')).status).toBe('done')
})

test.each([
  ['antes da primeira série', 0],
  ['depois de uma série feita', 1],
])('app troca o exercício %s, grava, conclui e lê de volta', async (_, doneSets) => {
  state.db = aluno(env, ANA)
  await createSessionDoc(ANA, 'troca', { ...newSession(), startedAt: Date.now() })
  const active = await getSession(ANA, 'troca')
  const original = active.exercises[0]
  original.sets = original.sets.map((set, index) => (index < doneSets ? { ...set, done: true, doneAt: Date.now() } : { ...set, done: false }))
  const { session: swapped, index } = swapExercise(active, 0, { id: 'outro-exercicio', ...original.ex, name: 'Outro exercício' })
  await saveSessionProgress(ANA, 'troca', swapped)
  const saved = await getSession(ANA, 'troca')
  expect(saved.exercises[index]).toMatchObject({ exerciseId: 'outro-exercicio', swappedFrom: original.ex.name })
  await commitFinishedSession(ANA, { ...saved, status: 'done', finishedAt: Date.now() }, { exerciseStats: {} }, { releaseLock: true })
  expect(await getSession(ANA, 'troca')).toMatchObject({ status: 'done', exercises: saved.exercises })
})

test('app adiciona item pelo ID ao dia v2', async () => {
  state.db = aluno(env, ANA)
  const date = '2026-10-16'
  await setDoc(doc(state.db, 'users', ANA, 'foodDays', date), foodDayData(date, { items: [], itemOrder: [], schemaVersion: 2 }))
  const item = foodItem({ id: 'it123' })
  await addToDayDoc(ANA, date, [item])
  expect((await getFoodDay(ANA, date)).items.map((entry) => entry.id)).toEqual(['it123'])
})
