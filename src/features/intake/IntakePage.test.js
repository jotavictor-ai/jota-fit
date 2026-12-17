import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { OUTPUT } from '../../../scripts/skills-sources.mjs'
import { foodKeys } from '@/features/food/queries'
import { skillKeys } from '@/features/skills/queries'
import { explorerKeys } from '@/lib/explorer/queries'
import { unavailableError } from '@/lib/reads'
import { indexCatalog } from '@/lib/skills/catalog'
import { Conversation } from './Conversation'
import { IntakePage } from './IntakePage'
import { intakeKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' }, profile: { name: 'Ana' } }) }))

const catalog = indexCatalog(JSON.parse(readFileSync(OUTPUT, 'utf8')))
const SAVED_QUIZ = {
  goal: 'parada-de-mao',
  start: {
    'empurrar-frente': 'flexao',
    'puxar-vertical': 'dead-hang',
    core: 'prancha',
    agachamento: 'agachamento',
  },
  answers: { flexoes: 8, barras: 0, prancha: 40, agachamentos: 20 },
  at: '2026-12-16T14:02:00.000Z',
}

async function abrir(lerFicha, { entry = null, withCatalog = false } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  try {
    client.setQueryData(foodKeys.body('ana'), null)
    if (entry !== undefined) client.setQueryData(explorerKeys.entry('ana'), entry)
    if (withCatalog) client.setQueryData(skillKeys.catalog, catalog)
    await client.prefetchQuery({ queryKey: intakeKeys.doc('ana'), queryFn: lerFicha, retry: false })
    return renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, { initialEntries: ['/ficha'] }, createElement(IntakePage))))
  } finally {
    client.clear()
  }
}

test('sem cópia da ficha oferece outra leitura e preserva as respostas que podem estar no servidor', async () => {
  const html = await abrir(() => Promise.reject(unavailableError()))
  expect(html).toContain('Tentar de novo')
  expect(html).not.toContain('Qual é o seu objetivo principal?')
})

test('ausência confirmada da ficha abre a primeira pergunta', async () => {
  expect(await abrir(() => null)).toContain('Qual é o seu objetivo principal?')
})

test('tela de pergunta do teste mostra atalhos da faixa e opção de pular sempre visível', () => {
  const html = renderToStaticMarkup(
    createElement(MemoryRouter, null,
      createElement(Conversation, {
        uid: 'ana',
        initialAnswers: { goal: 'calistenia', experience: 'iniciante' },
        initialStep: 'teste_flexoes',
        catalog,
        ctx: { coach: '', last: null, weighedToday: false },
        onFinish: () => {},
        onLater: () => {},
      })),
  )
  expect(html).toContain('Quantas flexões seguidas você faz?')
  expect(html).toContain('Não sei / pular o teste')
  expect(html).toContain('Definir 15 flexões')
  expect(html).toContain('Definir 25 flexões')
})

test('quem já tem quiz pula o teste e vê Seu ponto de partida com os 4 degraus e aviso sem conquista', () => {
  const html = renderToStaticMarkup(
    createElement(MemoryRouter, null,
      createElement(Conversation, {
        uid: 'ana',
        initialAnswers: { goal: 'calistenia', experience: 'intermediario' },
        initialStep: 'teste_flexoes',
        existingQuiz: SAVED_QUIZ,
        catalog,
        ctx: { coach: '', last: null, weighedToday: false },
        onFinish: () => {},
        onLater: () => {},
      })),
  )
  expect(html).toContain('Seu ponto de partida')
  expect(html).toContain('Você já fez o teste de 1 minuto antes')
  expect(html).toContain('Flexão')
  expect(html).toContain('Pendurado na barra')
  expect(html).toContain('Prancha')
  expect(html).toContain('Agachamento livre')
  expect(html).toContain('Nada aqui conta como conquista ainda')
  expect(html).toContain('Continuar cadastro')
  expect(html).not.toContain('Quantas flexões seguidas você faz?')
})

test('Minha ficha exibe o resumo dos degraus quando a conta já tem quiz', async () => {
  const savedIntake = {
    goal: 'calistenia',
    experience: 'intermediario',
    daysPerWeek: 4,
    sessionMin: 60,
    setup: ['peso_corporal'],
    limitations: [],
    limitationsNote: null,
    sex: 'feminino',
    birthYear: 1997,
    heightCm: 165,
    weightKg: 60,
    targetWeightKg: null,
    food: [],
    foodNote: null,
    updatedAtMs: Date.now(),
  }
  const html = await abrir(() => savedIntake, {
    entry: { channel: null, page: null, campaign: null, originAt: null, quiz: SAVED_QUIZ },
    withCatalog: true,
  })
  expect(html).toContain('Seus degraus no mapa')
  expect(html).toContain('Pendurado na barra')
  expect(html).toContain('Abrir mapa de skills')
})
