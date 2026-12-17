import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { useAuth } from '@/features/auth/AuthProvider'
import { OpeningQueries as FoodQueries } from '@/features/food/FoodPage'
import { useFoodDay } from '@/features/food/queries'
import { OpeningQueries as SkillsQueries } from '@/features/skills/SkillsPage'
import { useSkillProgress, useSkillsCatalog } from '@/features/skills/queries'
import { OpeningQueries as TrainingQueries } from '@/features/training/TrainingPage'
import { useActiveProgram } from '@/features/training/queries'
import { RequireAuth, RequireExplorerOwner } from './guards'

vi.mock('react-router', async (load) => {
  const actual = await load()
  return {
    ...actual,
    Navigate: ({ to, state }) => createElement('div', { 'data-redirect-to': to, 'data-redirect-state': JSON.stringify(state ?? null) }),
  }
})
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('@/features/food/queries', () => ({ useFoodDay: vi.fn() }))
vi.mock('@/features/food/shared', async (load) => ({ ...await load(), useToday: () => '2026-12-06' }))
vi.mock('@/features/skills/queries', () => ({ useSkillProgress: vi.fn(), useSkillsCatalog: vi.fn() }))
vi.mock('@/features/training/queries', () => ({ useActiveProgram: vi.fn() }))

beforeEach(() => {
  vi.clearAllMocks()
  useAuth.mockReturnValue({ status: 'signedIn', user: { uid: 'ana' }, profile: null, profileStatus: 'pending' })
})

function abrir(path) {
  const element = 'Conteúdo protegido'
  const router = createMemoryRouter([{ element: createElement(RequireAuth), children: [
    { path: 'treino', element, handle: { OpeningQueries: TrainingQueries } },
    { path: 'skills', element, handle: { OpeningQueries: SkillsQueries } },
    { path: 'comida', element, handle: { OpeningQueries: FoodQueries } },
    { path: '*', element },
  ] }], { initialEntries: [path] })
  try {
    return renderToStaticMarkup(createElement(RouterProvider, { router }))
  } finally {
    router.dispose()
  }
}

test('Treino inicia o programa da conta autenticada enquanto aguarda o perfil', () => {
  const html = abrir('/treino/')
  expect(useActiveProgram).toHaveBeenCalledWith('ana', { enabled: true })
  expect(useSkillProgress).not.toHaveBeenCalled()
  expect(html).toContain('Abrindo seu perfil')
  expect(html).not.toContain('Conteúdo protegido')
})

test('Skills inicia o catálogo e o progresso da própria conta enquanto aguarda o perfil', () => {
  const html = abrir('/skills')
  expect(useSkillsCatalog).toHaveBeenCalledOnce()
  expect(useSkillProgress).toHaveBeenCalledWith('ana')
  expect(useActiveProgram).not.toHaveBeenCalled()
  expect(html).not.toContain('Conteúdo protegido')
})

test('Treinos alternativos mantém desabilitada a leitura do programa principal', () => {
  abrir('/treino?aba=alternativos')
  expect(useActiveProgram).toHaveBeenCalledWith('ana', { enabled: false })
})

test.each([['', '2026-12-06'], ['2026-12-01', '2026-12-01'], ['2099-01-01', '2026-12-06'], ['invalida', '2026-12-06']])('Comida antecipa só o dia selecionado com date=%s', (date, esperado) => {
  const html = abrir('/comida?date=' + date)
  expect(useFoodDay).toHaveBeenCalledExactlyOnceWith('ana', esperado)
  expect(useActiveProgram).not.toHaveBeenCalled()
  expect(useSkillProgress).not.toHaveBeenCalled()
  expect(html).not.toContain('Conteúdo protegido')
})

test.each(['/treino/biblioteca', '/comida/adicionar', '/perfil'])('a entrada em %s preserva as leituras da sua rota', (path) => {
  abrir(path)
  expect(useActiveProgram).not.toHaveBeenCalled()
  expect(useSkillProgress).not.toHaveBeenCalled()
  expect(useFoodDay).not.toHaveBeenCalled()
})

test.each(['loading', 'signedOut'])('aguarda autenticação para ler dados privados no estado %s', (status) => {
  useAuth.mockReturnValue({ status, user: null, profile: null })
  for (const path of ['/treino', '/skills', '/comida']) expect(abrir(path)).not.toContain('Conteúdo protegido')
  expect(useActiveProgram).not.toHaveBeenCalled()
  expect(useSkillProgress).not.toHaveBeenCalled()
  expect(useFoodDay).not.toHaveBeenCalled()
})

test('preserva o destino /skills/:id nos redirecionamentos de conta nova (/entrar, /bem-vindo e /ficha)', () => {
  function navegar(authValue, initialPath) {
    useAuth.mockReturnValue(authValue)
    const router = createMemoryRouter([
      {
        element: createElement(RequireAuth),
        children: [
          { path: 'skills/:skillId', element: 'Skill aberta' },
        ],
      },
    ], { initialEntries: [initialPath] })
    try {
      const html = renderToStaticMarkup(createElement(RouterProvider, { router }))
      const to = html.match(/data-redirect-to="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&') ?? null
      const stateRaw = html.match(/data-redirect-state="([^"]+)"/)?.[1]?.replace(/&quot;/g, '"') ?? 'null'
      return { html, to, state: JSON.parse(stateRaw) }
    } finally {
      router.dispose()
    }
  }

  // Sem login -> /entrar?next=%2Fskills%2Fflexao-escapular
  const r1 = navegar({ status: 'signedOut', user: null, profile: null }, '/skills/flexao-escapular')
  expect(r1.to).toBe('/entrar?next=%2Fskills%2Fflexao-escapular')

  // Conta nova sem nome -> /bem-vindo?next=%2Fskills%2Fflexao-escapular + state.from
  const r2 = navegar({ status: 'signedIn', user: { uid: 'ana' }, profile: { name: '', isNew: true }, profileStatus: 'success' }, '/skills/flexao-escapular')
  expect(r2.to).toBe('/bem-vindo?next=%2Fskills%2Fflexao-escapular')
  expect(r2.state).toEqual({ from: '/skills/flexao-escapular' })

  // Conta nova com nome -> /ficha?next=%2Fskills%2Fflexao-escapular + state.from
  const r3 = navegar({ status: 'signedIn', user: { uid: 'ana' }, profile: { name: 'Ana', isNew: true }, profileStatus: 'success' }, '/skills/flexao-escapular')
  expect(r3.to).toBe('/ficha?next=%2Fskills%2Fflexao-escapular')
  expect(r3.state).toEqual({ from: '/skills/flexao-escapular' })

  // Depois da ficha (isNew: false) -> abre a skill direto
  const r4 = navegar({ status: 'signedIn', user: { uid: 'ana' }, profile: { name: 'Ana', isNew: false }, profileStatus: 'success' }, '/skills/flexao-escapular')
  expect(r4.to).toBeNull()
  expect(r4.html).toContain('Skill aberta')
})

test('RequireExplorerOwner libera /painel só para o e-mail verificado do João e redireciona qualquer outro para /', () => {
  function tentarPainel(user, role = 'personal') {
    useAuth.mockReturnValue({ status: 'signedIn', user, role, profile: { name: 'Teste', isNew: false }, profileStatus: 'success' })
    const router = createMemoryRouter([
      {
        element: createElement(RequireExplorerOwner),
        children: [{ path: 'painel', element: 'Painel aberto' }],
      },
    ], { initialEntries: ['/painel'] })
    try {
      return renderToStaticMarkup(createElement(RouterProvider, { router }))
    } finally {
      router.dispose()
    }
  }

  expect(tentarPainel({ uid: 'joao', email: 'joaovs.goncalves1@gmail.com', emailVerified: true })).toContain('Painel aberto')
  expect(tentarPainel({ uid: 'joao', email: 'joaovs.goncalves1@gmail.com', emailVerified: false })).toContain('data-redirect-to="/"')
  expect(tentarPainel({ uid: 'outro', email: 'outro@gmail.com', emailVerified: true }, 'personal')).toContain('data-redirect-to="/"')
  expect(tentarPainel({ uid: 'ana', email: 'ana@exemplo.com', emailVerified: true }, 'aluno')).toContain('data-redirect-to="/"')
})
