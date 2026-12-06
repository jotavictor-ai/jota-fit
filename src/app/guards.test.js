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
import { RequireAuth } from './guards'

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
