// JF-07: o adaptador do Alfred (Admin SDK, fora das regras) grava no formato v2 e o app, com as regras
// valendo, lê e edita o que ele gravou. O adaptador testado vem de JF07_ADAPTER (cópia apontada para esta árvore).
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { doc, getDoc } from 'firebase/firestore'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { getActiveProgram, saveProgram } from '../../src/lib/program/programs'
import { getSession, saveSessionProgress } from '../../src/lib/training/store'
import { addToDayDoc, getFoodDay } from '../../src/lib/food/store'
import { localDateKey } from '../../src/lib/training/dates'
import { ANA, aluno, createEnv, foodItem, seed } from './setup.js'

const adapterPath = process.env.JF07_ADAPTER
const state = vi.hoisted(() => ({ db: null }))
vi.mock('@/lib/firebase', () => ({ get db() { return state.db } }))
let env
let admin
let dispatch
let backend
const today = localDateKey(Date.now(), 'America/Fortaleza')
let counter = 0
const call = async (operation, payload) => {
  const result = await dispatch({ operation, payload, request_id: `t${Date.now()}_${counter++}`, dry_run: false }, backend)
  expect(result.ok, JSON.stringify(result)).toBe(true)
  return result
}
const raw = async (path) => (await admin.doc(`users/${ANA}/${path}`).get()).data()
const kids = async (path) => (await admin.collection(`users/${ANA}/${path}`).get()).docs.map((item) => item.id).sort()

beforeAll(async () => {
  env = await createEnv()
  ;({ dispatch } = await import(/* @vite-ignore */ adapterPath))
  const app = initializeApp({ projectId: 'demo-jotafit' }, 'jf07-alfred')
  admin = getFirestore(app)
  backend = { db: admin, uid: ANA, timestamp: Timestamp.fromMillis, now: () => Date.now() }
})
beforeEach(async () => { await env.clearFirestore(); await seed(env); state.db = aluno(env, ANA) })
afterAll(async () => { await env?.cleanup(); for (const app of [admin?.app]) if (app) await deleteApp(app) })

test.skipIf(!adapterPath)('dia de comida: adaptador grava v2, app lê, edita, e o adaptador vê a edição', async () => {
  const created = await call('foods.create', { food: { name: 'Arroz teste', servingLabel: '100 g', servingGrams: 100, kcal: 130, proteinG: 2.7, carbsG: 28, fatG: 0.3, fiberG: 0.4 } })
  const foodId = Object.keys(created.readback)[0].split('/')[1]
  await call('food.add', { date: today, food_id: foodId, slot: 'almoco', quantity: { grams: 150 } })
  const parent = await raw(`foodDays/${today}`)
  expect(parent.schemaVersion).toBe(2)
  expect(parent.items).toEqual([])
  expect(await kids(`foodDays/${today}/items`)).toHaveLength(1)
  const seen = await getFoodDay(ANA, today)
  expect(seen.items).toHaveLength(1)
  await addToDayDoc(ANA, today, [foodItem({ id: 'app_item' })])
  const fromAdapter = await dispatch({ operation: 'food.get', payload: { date: today } }, backend)
  expect(fromAdapter.result.items.map((item) => item.id)).toContain('app_item')
  await call('food.remove', { date: today, item_id: 'app_item' })
  expect((await getFoodDay(ANA, today)).items.map((item) => item.id)).toEqual([seen.items[0].id])
  expect(await kids(`foodDays/${today}/items`)).toHaveLength(1)
})

test.skipIf(!adapterPath)('programa e treino: adaptador cria v2 com ponteiro, app lê e edita, adaptador treina e conclui', async () => {
  const program = { name: 'Programa do Alfred', goal: null, days: [{ id: 'a', name: 'Treino A', focus: '', items: [
    { id: 'i1', exerciseId: 'barra-fixa-explosiva', sets: 3, repMin: 5, repMax: 8 },
    { id: 'i2', exerciseId: 'barra-fixa-explosiva', sets: 2, repMin: 5, repMax: 8 },
  ] }] }
  const created = await call('programs.create', { program })
  const path = Object.keys(created.readback).find((key) => key.startsWith('programs/'))
  const programId = path.split('/')[1]
  expect((await raw(path)).schemaVersion).toBe(2)
  expect(await kids(`${path}/days`)).toEqual(['00'])
  expect(await kids(`${path}/days/00/items`)).toEqual(['00', '01'])
  expect((await getDoc(doc(state.db, 'users', ANA))).data().activeProgramId).toBe(programId)
  const active = await getActiveProgram(ANA)
  expect(active.days[0].items.map((item) => item.id)).toEqual(['i1', 'i2'])
  const { commit } = saveProgram({ ownerUid: ANA, programId, program: { ...active, name: 'Editado no app' }, isNew: false, author: { uid: ANA, name: ANA } })
  await commit
  const fromAdapter = await dispatch({ operation: 'program.get', payload: { id: programId } }, backend)
  expect(fromAdapter.result.name).toBe('Editado no app')
  expect(fromAdapter.result.active).toBe(true)

  const started = await call('training.start', { program_id: programId, day_id: 'a', date: today })
  const sessionPath = Object.keys(started.readback).find((key) => key.startsWith('sessions/'))
  const sessionId = sessionPath.split('/')[1]
  expect((await raw(sessionPath)).schemaVersion).toBe(2)
  expect(await kids(`${sessionPath}/exercises`)).toEqual(['00', '01'])
  expect(await kids(`${sessionPath}/exercises/00/sets`)).toEqual(['00', '01', '02'])
  await call('training.set', { session_id: sessionId, exercise_index: 0, set_index: 0, set: { done: true, reps: 6 } })
  const session = await getSession(ANA, sessionId)
  expect(session.exercises[0].sets[0].done).toBe(true)
  session.exercises[0].sets[1] = { ...session.exercises[0].sets[1], done: true, reps: 7 }
  await saveSessionProgress(ANA, sessionId, session)
  await call('training.finish', { session_id: sessionId, durationSec: 1200, note: 'feito pelo Alfred' })
  // Leitura cache-primeiro mostra o que o aparelho tem e entrega a versão do servidor em seguida, como no v1.
  const done = await new Promise((resolve, reject) => { getSession(ANA, sessionId, resolve).catch(reject) })
  expect(done.status).toBe('done')
  expect(done.exercises[0].sets.slice(0, 2).map((set) => [set.done, set.reps])).toEqual([[true, 6], [true, 7]])
})

test.skipIf(!adapterPath)('programa principal não pode ser apagado pelo adaptador; ativar move só o ponteiro', async () => {
  const one = await call('programs.create', { program: { name: 'Um', goal: null, days: [{ id: 'a', name: 'A', items: [{ id: 'x', exerciseId: 'barra-fixa-explosiva' }] }] } })
  const two = await call('programs.create', { program: { name: 'Dois', goal: null, days: [{ id: 'a', name: 'A', items: [{ id: 'y', exerciseId: 'barra-fixa-explosiva' }] }] } })
  const first = Object.keys(one.readback).find((key) => key.startsWith('programs/')).split('/')[1]
  const second = Object.keys(two.readback).find((key) => key.startsWith('programs/')).split('/')[1]
  const refused = await dispatch({ operation: 'programs.delete', payload: { id: second, confirm_delete: true }, request_id: 'del1', dry_run: false }, backend)
  expect(refused.error.code).toBe('active_program_delete')
  await call('programs.activate', { program_id: first, active: true })
  expect((await getActiveProgram(ANA)).name).toBe('Um')
  await call('programs.delete', { id: second, confirm_delete: true })
  expect(await kids(`programs/${second}/days`)).toEqual([])
})
