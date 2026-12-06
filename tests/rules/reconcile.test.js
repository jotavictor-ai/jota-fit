import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { deleteDoc, doc, getDoc } from 'firebase/firestore'
import { repairPendingStats } from '../../src/lib/training/service.js'
import { ANA, aluno, createEnv, seed, seedTraining } from './setup.js'

let env

beforeAll(async () => { env = await createEnv() })
beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await seedTraining(env)
})
afterAll(async () => { await env?.cleanup() })

test('recria stats/training e stats/reports das sessões do servidor sem fila local', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await deleteDoc(doc(ctx.firestore(), 'users', ANA, 'stats', 'training'))
  })
  const db = aluno(env, ANA)
  await repairPendingStats(ANA, { db })
  const training = await getDoc(doc(db, 'users', ANA, 'stats', 'training'))
  const reports = await getDoc(doc(db, 'users', ANA, 'stats', 'reports'))
  expect(training.data()?.totalSessions).toBe(1)
  expect(reports.data()?.total?.sessions).toBe(1)
})

test('segunda reconciliação em outro aparelho não regrava resumos iguais', async () => {
  const firstDb = aluno(env, ANA)
  expect((await repairPendingStats(ANA, { db: firstDb })).statsChanged).toBe(true)
  const trainingRef = doc(firstDb, 'users', ANA, 'stats', 'training')
  const reportsRef = doc(firstDb, 'users', ANA, 'stats', 'reports')
  const training = await getDoc(trainingRef)
  const reports = await getDoc(reportsRef)
  const secondDb = aluno(env, ANA)
  const second = await repairPendingStats(ANA, { db: secondDb })
  const trainingAgain = await getDoc(doc(secondDb, 'users', ANA, 'stats', 'training'))
  const reportsAgain = await getDoc(doc(secondDb, 'users', ANA, 'stats', 'reports'))
  expect(second.statsChanged).toBe(false)
  expect(trainingAgain.data()?.updatedAt).toEqual(training.data()?.updatedAt)
  expect(reportsAgain.data()?.updatedAt).toEqual(reports.data()?.updatedAt)
})
