import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { keys } from '@/features/students/queries'
import { buildIndex } from '@/lib/catalog/search'
import { unavailableError } from '@/lib/reads'
import { ProgramEditorPage } from './ProgramEditorPage'
import { trainingKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' }, profile: { name: 'Ana' }, role: 'aluno' }) }))

test.each([
  ['vínculo', '/treino/novo', keys.coaches('ana')],
  ['catálogo do exercício a incluir', '/treino/novo?incluir=flexao', trainingKeys.catalog],
])('editor pede nova leitura de %s antes de montar o programa', async (_, rota, chave) => {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  const router = createMemoryRouter([{ path: '/treino/novo', Component: ProgramEditorPage }], { initialEntries: [rota] })
  try {
    client.setQueryData(trainingKeys.active('ana'), null)
    if (rota.includes('incluir')) client.setQueryData(keys.coaches('ana'), [])
    await client.prefetchQuery({ queryKey: chave, queryFn: () => Promise.reject(unavailableError()), retry: false })
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })))
    expect(html).toContain('Tentar de novo')
    expect(html).not.toContain('Salvar programa')
  } finally {
    router.dispose()
    client.clear()
  }
})

test('editor mantém exercício próprio em cache quando sua atualização falha', () => {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  const router = createMemoryRouter([{ path: '/treino/novo', Component: ProgramEditorPage }], { initialEntries: ['/treino/novo?incluir=meu-supino'] })
  const exercise = { id: 'meu-supino', name: 'Meu supino', group: 'Peito', equipment: 'Barra', custom: true }
  try {
    client.setQueryData(trainingKeys.active('ana'), null)
    client.setQueryData(keys.coaches('ana'), [])
    client.setQueryData(trainingKeys.catalog, { items: [], byId: new Map(), index: buildIndex([]) })
    client.setQueryData(trainingKeys.own('ana'), [exercise])
    client.getQueryCache().find({ queryKey: trainingKeys.own('ana') }).setState({ status: 'error', error: new Error('consulta recusada') })
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })))
    expect(html.includes('Novo programa')).toBe(true)
    expect(html.includes('Meu supino')).toBe(true)
    expect(html.includes('Não consegui atualizar seus exercícios')).toBe(true)
  } finally {
    router.dispose()
    client.clear()
  }
})
