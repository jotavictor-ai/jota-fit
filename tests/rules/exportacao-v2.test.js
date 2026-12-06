import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { doc, writeBatch } from 'firebase/firestore'
import { lerDadosDaConta } from '../../src/lib/exportacao/leitura'
import { splitFoodDay, splitProgram, splitSession } from '../../src/lib/jf07-v2'
import { ANA, aluno, createEnv, foodDayData, newProgram, newSession, seed } from './setup.js'

const session = vi.hoisted(() => ({ auth: { currentUser: null }, db: null }))
vi.mock('@/lib/firebase', () => ({ auth: session.auth, get db() { return session.db } }))
let env
beforeAll(async () => {
  env = await createEnv()
  await env.clearFirestore()
  await seed(env)
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const batch = writeBatch(db)
    const writes = [
      ...splitProgram(`users/${ANA}/programs/v2p`, newProgram(ANA)),
      ...splitSession(`users/${ANA}/sessions/v2s`, newSession()),
      ...splitFoodDay(`users/${ANA}/foodDays/2026-10-16`, foodDayData('2026-10-16')),
    ]
    for (const write of writes) batch.set(doc(db, write.path), write.data)
    await batch.commit()
  })
  session.auth.currentUser = { uid: ANA, email: `${ANA}@exemplo.com` }
  session.db = aluno(env, ANA)
})
afterAll(async () => { await env?.cleanup() })

test('exportação inclui filhos v2 de programa, sessão e dia alimentar', async () => {
  const { colecoes } = await lerDadosDaConta()
  expect(colecoes.programs.find((row) => row.id === 'v2p').dados.days[0].items).toHaveLength(1)
  expect(colecoes.sessions.find((row) => row.id === 'v2s').dados.exercises[0].sets).toHaveLength(3)
  expect(colecoes.foodDays.find((row) => row.id === '2026-10-16').dados.items).toHaveLength(1)
})
