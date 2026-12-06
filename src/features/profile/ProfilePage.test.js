import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import { ProfilePage } from './ProfilePage'
import { useStudents } from '@/features/students/queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({
  user: { uid: 'personal', email: 'personal@example.test' },
  profile: { name: 'Personal' }, role: 'personal',
}) }))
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

test('Perfil mostra total de alunos ativos sem carregar todos os vínculos', () => {
  const client = new QueryClient()
  try {
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, null, createElement(ProfilePage))))
    expect(html).toContain('Alunos ativos')
    expect(html).toContain('>21</span>')
    expect(useStudents).not.toHaveBeenCalled()
  } finally {
    client.clear()
  }
})
