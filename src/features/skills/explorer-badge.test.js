// Selo discreto "Seu degrau pelo teste" no mapa de skills e na página da skill, sem gravar conquista.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, test, vi } from 'vitest'
import { OUTPUT } from '../../../scripts/skills-sources.mjs'
import { explorerKeys } from '@/lib/explorer/queries'
import { indexCatalog } from '@/lib/skills/catalog'
import { SkillsPage } from './SkillsPage'
import { SkillPage } from './SkillPage'
import { skillKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' }, profile: { name: 'Ana' } }) }))
vi.mock('@/features/students/queries', () => ({ useMyCoaches: () => ({ isSuccess: true, data: [] }) }))
vi.mock('@/features/food/shared', () => ({ useToday: () => '2026-12-16' }))
vi.mock('@/features/training/queries', () => ({
  useCatalog: () => ({ data: null, isPending: false, isError: false }),
  useActiveProgram: () => ({ data: null }),
  useExerciseStats: () => ({ data: null }),
}))
vi.mock('@/lib/skills/store', () => ({ getSkillProgress: vi.fn(), saveSkillProgress: vi.fn() }))
vi.mock('@/lib/coach', () => ({ getStudentLink: vi.fn() }))
vi.mock('@/lib/explorer/store', () => ({ readExplorerEntry: vi.fn().mockResolvedValue(null), syncExplorerEntry: vi.fn() }))

const catalog = indexCatalog(JSON.parse(readFileSync(OUTPUT, 'utf8')))
const QUIZ_ENTRY = {
  channel: 'qr',
  page: 'teste',
  campaign: 'teste',
  originAt: '2026-12-16T14:00:00.000Z',
  quiz: {
    goal: 'parada-de-mao',
    start: {
      'empurrar-frente': 'flexao',
      'puxar-vertical': 'dead-hang',
      core: 'prancha',
      agachamento: 'agachamento',
    },
    answers: { flexoes: 8, barras: 0, prancha: 40, agachamentos: 20 },
    at: '2026-12-16T14:02:00.000Z',
  },
}

afterEach(() => vi.unstubAllGlobals())

function renderWithClient(element, path, { entry = QUIZ_ENTRY } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  client.setQueryData(skillKeys.catalog, catalog)
  client.setQueryData(skillKeys.progress('ana'), { skills: {} })
  if (entry) client.setQueryData(explorerKeys.entry('ana'), entry)
  try {
    return renderToStaticMarkup(
      createElement(QueryClientProvider, { client },
        createElement(MemoryRouter, { initialEntries: [path] }, element)),
    )
  } finally {
    client.clear()
  }
}

test('mapa de skills mostra o selo "Seu degrau pelo teste" na visão geral e na trilha, sem marcar conquista', () => {
  const overview = renderWithClient(createElement(SkillsPage), '/skills?trilha=todas')
  expect(overview).toContain('Seu degrau pelo teste')
  expect(overview).toContain('Flexão')
  expect(overview).toContain('Pendurado na barra')
  expect(overview).toContain('Prancha')
  expect(overview).toContain('Agachamento livre')
  // Zero conquistas gravadas
  expect(overview).toContain('0 de ')

  const trail = renderWithClient(createElement(SkillsPage), '/skills?trilha=empurrar-frente')
  expect(trail).toContain('Seu degrau pelo teste')
  expect(trail).toContain('id="skill-flexao"')
})

test('página da skill exibe o selo apenas no degrau de partida e aceita fallback do localStorage', () => {
  const routes = createElement(Routes, null, createElement(Route, { path: '/skills/:skillId', element: createElement(SkillPage) }))

  const flexao = renderWithClient(routes, '/skills/flexao')
  expect(flexao).toContain('Seu degrau pelo teste')

  const paradaLivre = renderWithClient(routes, '/skills/parada-livre')
  expect(paradaLivre).not.toContain('Seu degrau pelo teste')

  // Fallback puro do localStorage (ex.: prévia com regras antigas)
  vi.stubGlobal('localStorage', {
    getItem: (key) => (key === 'jf.explorer.v1' ? JSON.stringify({ v: 1, quiz: QUIZ_ENTRY.quiz }) : null),
  })
  const fallback = renderWithClient(routes, '/skills/dead-hang', { entry: null })
  expect(fallback).toContain('Seu degrau pelo teste')
})
