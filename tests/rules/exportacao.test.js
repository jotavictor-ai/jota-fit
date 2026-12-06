import { disableNetwork, doc, enableNetwork, getDocFromServer, writeBatch } from 'firebase/firestore'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { lerDadosDaConta } from '../../src/lib/exportacao/leitura'
import { ANA, JOAO, aluno, createEnv, personal, seed, seedSkills } from './setup.js'

const sessao = vi.hoisted(() => ({ auth: { currentUser: null }, db: null }))
vi.mock('@/lib/firebase', () => ({ auth: sessao.auth, get db() { return sessao.db } }))
let env

function entrar(uid, contexto) {
  sessao.auth.currentUser = { uid, email: uid + '@exemplo.com' }
  sessao.db = contexto(env, uid)
}

beforeAll(async () => {
  env = await createEnv()
  await env.clearFirestore()
  await seed(env)
  await seedSkills(env)
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const lote = writeBatch(db)
    for (let i = 0; i < 105; i++) {
      const dia = new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10)
      lote.set(doc(db, 'users', ANA, 'weights', dia), { date: dia, weightKg: 65.5 })
    }
    lote.set(doc(db, 'users', ANA, 'goals', 'antiga'), { kcal: 2000 })
    lote.set(doc(db, 'users', ANA, 'skills', 'reservado'), { foraDoContrato: true })
    await lote.commit()
  })
})

afterAll(async () => { await env?.cleanup() })

test('dona lê todas as páginas, os registros antigos e apenas o documento de skills permitido', async () => {
  entrar(ANA, aluno)
  const progresso = []
  const { perfil, colecoes, uid, email } = await lerDadosDaConta({ aoAvancar: (ponto) => progresso.push(ponto) })
  expect({ uid, email, nome: perfil.name }).toEqual({ uid: ANA, email: ANA + '@exemplo.com', nome: ANA })
  expect(colecoes.weights).toHaveLength(105)
  expect(new Set(colecoes.weights.map((item) => item.id)).size).toBe(105)
  expect(colecoes.foodLogs[0].dados.kcal).toBe(520)
  expect(colecoes.goals[0].id).toBe('antiga')
  expect(colecoes.skills.map((item) => item.id)).toEqual(['progress'])
  expect(colecoes.coachLinks.length).toBeGreaterThan(0)
  expect(colecoes.invites).toEqual([])
  expect(progresso.at(-1).concluidas).toBe(progresso.at(-1).total)
  expect(progresso.some((ponto, i) => i && ponto.concluidas === progresso[i - 1].concluidas
    && ponto.documentos - progresso[i - 1].documentos === 100)).toBe(true)
})

test('personal leva os vínculos e convites próprios, e nenhum treino ou peso do aluno ativo', async () => {
  entrar(JOAO, personal)
  const { colecoes, perfil } = await lerDadosDaConta()
  expect(perfil.name).toBe(JOAO)
  expect(colecoes.programs).toEqual([])
  expect(colecoes.weights).toEqual([])
  expect(colecoes.skills).toEqual([])
  expect(colecoes.invites.map((item) => item.dados.personalUid)).toEqual([JOAO])
  expect(colecoes.coachLinks.some((item) => item.dados.alunoId === ANA)).toBe(true)
})

test('sem servidor a leitura falha mesmo com o perfil disponível no cache', async () => {
  entrar(ANA, aluno)
  await getDocFromServer(doc(sessao.db, 'users', ANA))
  await disableNetwork(sessao.db)
  try {
    await expect(lerDadosDaConta()).rejects.toMatchObject({ code: 'unavailable' })
  } finally {
    await enableNetwork(sessao.db)
  }
})

test('troca de conta durante a leitura descarta o resultado', async () => {
  entrar(ANA, aluno)
  await expect(lerDadosDaConta({ aoAvancar: ({ concluidas }) => {
    if (concluidas === 1) sessao.auth.currentUser = { uid: JOAO }
  } })).rejects.toMatchObject({ code: 'unauthenticated' })
})
