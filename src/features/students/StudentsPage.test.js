import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import { StudentsPage } from './StudentsPage'

const turma = Array.from({ length: 100 }, (_, index) => ({
  id: `vinculo-${index}`,
  alunoId: `aluno-${index}`,
  alunoName: `Aluno ${index}`,
  status: 'active',
}))
const pagedQuery = vi.hoisted(() => ({ overrides: {} }))

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'personal' }, profile: { name: 'Personal' } }) }))
vi.mock('@/features/food/shared', () => ({ useToday: () => '2026-12-06' }))
vi.mock('@/features/intake/queries', () => ({ useIntakeStatus: () => ({}) }))
vi.mock('@/features/skills/queries', () => ({ usePendingSkillCounts: () => ({}) }))
vi.mock('./queries', () => ({
  keys: { invites: (uid) => ['invites', uid] },
  useStudents: () => ({ data: turma, isPending: false, isError: false }),
  usePagedStudents: () => ({ data: turma.slice(0, 20), isPending: false, isError: false, hasNextPage: true, ...pagedQuery.overrides }),
  useOpenInvites: () => ({ data: [], isPending: false, isError: false }),
}))
vi.mock('./panel', () => ({ useStudentPanel: (links) => ({ cards: links.filter((link) => link.status === 'active').map((link) => ({ id: link.alunoId })), loading: false }) }))
vi.mock('./StudentCard', () => ({ StudentCard: ({ card }) => createElement('span', null, card.id) }))

test('turma de 100 alunos abre com 20 cards e oferece carregar mais', () => {
  const client = new QueryClient()
  const html = renderToStaticMarkup(createElement(
    QueryClientProvider,
    { client },
    createElement(MemoryRouter, null, createElement(StudentsPage)),
  ))

  expect(html.match(/aluno-\d+/g)).toHaveLength(20)
  expect(html).toContain('Carregar mais')
  client.clear()
})

test('primeira página só com pausados não afirma que não há ativos nas próximas páginas', () => {
  pagedQuery.overrides = { data: turma.slice(0, 20).map((link) => ({ ...link, status: 'paused' })) }
  const client = new QueryClient()
  try {
    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, null, createElement(StudentsPage)),
    ))

    expect(html).toContain('Nenhum aluno ativo entre os alunos exibidos')
    expect(html).toContain('Carregar mais alunos')
  } finally {
    pagedQuery.overrides = {}
    client.clear()
  }
})

test('falha ao atualizar a lista mantém os alunos e mostra aviso com nova tentativa', () => {
  pagedQuery.overrides = { isError: true, error: { code: 'unavailable' }, refetch: vi.fn() }
  const client = new QueryClient()
  try {
    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, null, createElement(StudentsPage)),
    ))

    expect(html.includes('aluno-0')).toBe(true)
    expect(html.includes('Sem conexão com o servidor')).toBe(true)
    expect(html.includes('Tentar de novo')).toBe(true)
  } finally {
    pagedQuery.overrides = {}
    client.clear()
  }
})
