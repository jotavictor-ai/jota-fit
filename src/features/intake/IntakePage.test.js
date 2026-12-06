import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { foodKeys } from '@/features/food/queries'
import { unavailableError } from '@/lib/reads'
import { IntakePage } from './IntakePage'
import { intakeKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' }, profile: { name: 'Ana' } }) }))

async function abrir(lerFicha) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  try {
    client.setQueryData(foodKeys.body('ana'), null)
    await client.prefetchQuery({ queryKey: intakeKeys.doc('ana'), queryFn: lerFicha, retry: false })
    return renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, { initialEntries: ['/ficha'] }, createElement(IntakePage))))
  } finally {
    client.clear()
  }
}

test('sem cópia da ficha oferece outra leitura e preserva as respostas que podem estar no servidor', async () => {
  const html = await abrir(() => Promise.reject(unavailableError()))
  expect(html).toContain('Tentar de novo')
  expect(html).not.toContain('Qual é o seu objetivo principal?')
})

test('ausência confirmada da ficha abre a primeira pergunta', async () => {
  expect(await abrir(() => null)).toContain('Qual é o seu objetivo principal?')
})
