import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { AppShell } from './AppShell'
import { trainingKeys } from '@/features/training/queries'

const auth = vi.hoisted(() => ({ role: 'aluno' }))
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' }, profile: { name: 'Ana' }, role: auth.role }) }))
vi.mock('@/features/training/usePendingRepair', () => ({ usePendingRepair: () => {} }))
vi.mock('@/features/profile/InstallOffer', () => ({ InstallOffer: () => null }))
afterEach(() => vi.unstubAllGlobals())

test('shell anuncia falta de conexão acima do conteúdo', () => {
  vi.stubGlobal('navigator', { onLine: false })
  const client = new QueryClient()
  const router = createMemoryRouter([{ Component: AppShell, children: [{ path: '/treino', element: createElement('p', null, 'Treino') }] }], { initialEntries: ['/treino'] })
  try {
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })))
    expect(html).toContain('Sem conexão')
    expect(html.indexOf('Sem conexão')).toBeLessThan(html.indexOf('Treino</p>'))
  } finally {
    router.dispose()
    client.clear()
  }
})

test('tela do app avisa recusa tardia mesmo após sair do resumo', () => {
  const client = new QueryClient()
  const router = createMemoryRouter([{ Component: AppShell, children: [{ path: '/treino', element: createElement('p', null, 'Treino') }] }], { initialEntries: ['/treino'] })
  client.setQueryData(trainingKeys.writeIssue('ana'), { sessionId: 's1', operation: 'finish', message: 'Sem permissão.' })
  try {
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })))
    expect(html.includes('Não foi possível concluir o treino')).toBe(true)
    expect(html.includes('Sem permissão.')).toBe(true)
    expect(html.includes('role="alert"')).toBe(true)
  } finally {
    router.dispose()
    client.clear()
  }
})

test('personal recebe a ilha compacta para os seis destinos em tela estreita', () => {
  auth.role = 'personal'
  const client = new QueryClient()
  const router = createMemoryRouter([{ Component: AppShell, children: [{ path: '/alunos', element: createElement('p', null, 'Alunos') }] }], { initialEntries: ['/alunos'] })
  try {
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })))
    const nav = html.match(/<nav\b[\s\S]*?<\/nav>/)?.[0]
    expect(nav?.match(/<a\b/g)).toHaveLength(6)
    expect(html).toContain('jf-nav-personal')
    expect(html).toContain('jf-personal-nav-layout')
  } finally {
    auth.role = 'aluno'
    router.dispose()
    client.clear()
  }
})
