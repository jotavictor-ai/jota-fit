import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { getActiveProgram, saveProgram } from '../../src/lib/program/programs'
import { commitFinishedSession, createSessionDoc, getSession } from '../../src/lib/training/store'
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

test('app adiciona item pelo ID ao dia v2', async () => {
  state.db = aluno(env, ANA)
  const date = '2026-10-16'
  await setDoc(doc(state.db, 'users', ANA, 'foodDays', date), foodDayData(date, { items: [], itemOrder: [], schemaVersion: 2 }))
  const item = foodItem({ id: 'it123' })
  await addToDayDoc(ANA, date, [item])
  expect((await getFoodDay(ANA, date)).items.map((entry) => entry.id)).toEqual(['it123'])
})
