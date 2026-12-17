import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { ProfilePage } from './ProfilePage'
import { useStudents } from '@/features/students/queries'

const authState = vi.hoisted(() => ({
  user: { uid: 'personal', email: 'personal@example.test', emailVerified: true },
  profile: { name: 'Personal' },
  role: 'personal',
}))

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => authState }))
vi.mock('@/features/students/queries', () => ({
  keys: { coaches: (uid) => ['coaches', uid] },
  useMyCoaches: () => ({ data: [], isPending: false, isError: false }),
  useStudents: vi.fn(() => ({ data: Array.from({ length: 21 }, () => ({ status: 'active' })), isError: false })),
  useActiveStudentCount: () => ({ data: 21, isError: false }),
}))
vi.mock('@/features/skills/queries', () => ({ useOwnSkills: () => ({ view: { summary: { ratio: 0, level: 1, inLevel: 0, needed: 10, xp: 0 } } }) }))
vi.mock('@/features/training/queries', () => ({ useTrainingStats: () => ({ data: { totalSessions: 0 }, isSuccess: true }) }))
vi.mock('@/features/intake/queries', () => ({ useIntake: () => ({ data: null, isSuccess: true }) }))
vi.mock('./install', () => ({ useAppInstalled: () => true }))
vi.mock('./DataExportCard', () => ({ DataExportCard: () => null }))
vi.mock('./InstallSheet', () => ({ InstallSheet: () => null }))

function renderProfile() {
  const client = new QueryClient()
  try {
    return renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, null, createElement(ProfilePage))))
  } finally {
    client.clear()
  }
}

beforeEach(() => {
  authState.user = { uid: 'personal', email: 'personal@example.test', emailVerified: true }
  authState.profile = { name: 'Personal' }
  authState.role = 'personal'
  vi.clearAllMocks()
})

test('Perfil mostra total de alunos ativos sem carregar todos os vínculos e esconde link do painel de outros usuários', () => {
  const html = renderProfile()
  expect(html).toContain('Alunos ativos')
  expect(html).toContain('>21</span>')
  expect(html).not.toContain('Painel do mapa da calistenia')
  expect(html).not.toContain('/painel')
  expect(useStudents).not.toHaveBeenCalled()
})

test('Perfil do João com e-mail verificado exibe o link discreto para /painel', () => {
  authState.user = { uid: 'joao', email: 'joaovs.goncalves1@gmail.com', emailVerified: true }
  authState.profile = { name: 'João Victor' }
  const html = renderProfile()
  expect(html).toContain('Painel do mapa da calistenia')
  expect(html).toContain('href="/painel"')

  // Sem e-mail verificado, o link não aparece
  authState.user = { uid: 'joao', email: 'joaovs.goncalves1@gmail.com', emailVerified: false }
  expect(renderProfile()).not.toContain('Painel do mapa da calistenia')
})
