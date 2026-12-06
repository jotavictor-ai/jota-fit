import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { unavailableError } from '@/lib/reads'
import { AddFoodPage } from './AddFoodPage'
import { foodKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' } }) }))

async function abrir(aba, chave, ler) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  try {
    client.setQueryData(foodKeys.catalog, [])
    if (ler) await client.prefetchQuery({ queryKey: chave, queryFn: ler, retry: false })
    return renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, { initialEntries: ['/comida/adicionar?tab=' + aba] }, createElement(AddFoodPage))))
  } finally {
    client.clear()
  }
}

test.each([
  ['recentes', foodKeys.recent('ana'), 'Nada lançado ainda'],
  ['favoritos', foodKeys.foods('ana'), 'Nenhum favorito'],
  ['refeicoes', foodKeys.meals('ana'), 'Nenhuma refeição salva'],
  ['meus', foodKeys.foods('ana'), 'Nenhum alimento seu ainda'],
])('a aba %s só apresenta a lista vazia após uma leitura concluída', async (aba, chave, vazio) => {
  expect(await abrir(aba, chave)).not.toContain(vazio)
  const erro = await abrir(aba, chave, () => Promise.reject(unavailableError()))
  expect(erro).toContain('Tentar de novo')
  expect(erro).not.toContain(vazio)
  expect(await abrir(aba, chave, () => [])).toContain(vazio)
})

test('o rodapé não declara a refeição vazia enquanto abre o dia', async () => {
  const html = await abrir('recentes', foodKeys.recent('ana'), () => [])
  expect(html).not.toContain('nada ainda')
})
