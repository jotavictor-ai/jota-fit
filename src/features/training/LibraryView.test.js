import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import { buildIndex } from '@/lib/catalog/search'
import { loadCatalog } from '@/lib/catalog/catalog'
import { listOwnExercises } from '@/lib/exercises'
import { LibraryView } from './LibraryView'
import { trainingKeys, useLibrary } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' } }) }))
vi.mock('@/lib/catalog/catalog', async (importOriginal) => ({ ...await importOriginal(), loadCatalog: vi.fn() }))
vi.mock('@/lib/exercises', async (importOriginal) => ({ ...await importOriginal(), listOwnExercises: vi.fn() }))

test('falha dos exercícios próprios avisa sem ocultar os exercícios em cache na biblioteca', () => {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  const catalog = [{ id: 'supino', name: 'Supino', group: 'Peito', equipment: 'Barra' }]
  const own = [{ id: 'meu-supino', name: 'Meu supino', group: 'Peito', equipment: 'Barra', custom: true }]
  client.setQueryData(trainingKeys.catalog, { items: catalog, byId: new Map(catalog.map((item) => [item.id, item])), index: buildIndex(catalog) })
  client.setQueryData(trainingKeys.own('ana'), own)
  client.getQueryCache().find({ queryKey: trainingKeys.own('ana') }).setState({ status: 'error', error: new Error('consulta recusada') })
  try {
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, null, createElement(LibraryView))))
    expect(html).toMatch(/>2<\/span> exercícios/)
    expect(html).toContain('Não consegui atualizar seus exercícios')
    expect(html).toContain('Tentar de novo')
  } finally {
    client.clear()
  }
})

test('sem cache próprio, falha da consulta mantém o catálogo visível com aviso', () => {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  const catalog = [{ id: 'supino', name: 'Supino', group: 'Peito', equipment: 'Barra' }]
  client.setQueryData(trainingKeys.catalog, { items: catalog, byId: new Map([['supino', catalog[0]]]), index: buildIndex(catalog) })
  client.getQueryCache().build(client, { queryKey: trainingKeys.own('ana') }).setState({ status: 'error', error: new Error('consulta recusada') })
  try {
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, null, createElement(LibraryView))))
    expect(html).toMatch(/>1<\/span> exercício/)
    expect(html).toContain('Não consegui atualizar seus exercícios')
    expect(html).toContain('Tentar de novo')
  } finally {
    client.clear()
  }
})

test('sem catálogo em cache, nova tentativa prioriza o catálogo quando ambas as consultas falharam', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  await client.prefetchQuery({ queryKey: trainingKeys.catalog, queryFn: async () => { throw new Error('catálogo indisponível') }, retry: false })
  await client.prefetchQuery({ queryKey: trainingKeys.own('ana'), queryFn: async () => { throw new Error('próprios indisponíveis') }, retry: false })
  vi.mocked(loadCatalog).mockResolvedValue({ items: [], byId: new Map(), index: [] })
  vi.mocked(listOwnExercises).mockResolvedValue([])
  let library
  function Probe() {
    library = useLibrary()
    return null
  }
  try {
    renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(Probe)))
    await library.refetch()
    expect(loadCatalog).toHaveBeenCalledOnce()
  } finally {
    client.clear()
    vi.clearAllMocks()
  }
})
