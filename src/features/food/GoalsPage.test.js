import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { intakeKeys } from '@/features/intake/queries'
import { unavailableError } from '@/lib/reads'
import { GoalsPage } from './GoalsPage'
import { foodKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'joao' }, profile: { name: 'João' } }) }))
const rota = '/comida/metas?aluno=ana'
const chave = ['student', 'joao', 'ana']

async function abrir(preparar) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  try {
    client.setQueryData(foodKeys.body('ana'), null)
    client.setQueryData(intakeKeys.doc('ana'), null)
    if (preparar) await preparar(client)
    return renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, { initialEntries: [rota] }, createElement(GoalsPage))))
  } finally {
    client.clear()
  }
}

test('leitura do vínculo em andamento ou com erro não anuncia ausência de meta', async () => {
  expect(await abrir()).not.toContain('Nenhuma meta definida')
  const html = await abrir((client) => client.prefetchQuery({ queryKey: chave, queryFn: () => Promise.reject(unavailableError()), retry: false }))
  expect(html).not.toContain('Nenhuma meta definida')
  expect(html).toContain('Tentar de novo')
})

test('vínculo ativo e meta ausente confirmada abrem o formulário com a indicação de primeira meta', async () => {
  const html = await abrir((client) => {
    client.setQueryData(chave, { status: 'active', alunoName: 'Ana' })
    client.setQueryData(foodKeys.profile('ana'), null)
  })
  expect(html).toContain('Nenhuma meta definida ainda.')
  expect(html).toContain('Salvar a meta de Ana')
})
