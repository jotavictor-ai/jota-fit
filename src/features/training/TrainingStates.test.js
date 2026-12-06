import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { keys } from '@/features/students/queries'
import { TrainingPage } from './TrainingPage'
import { trainingKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' } }) }))

function render(client) {
  return renderToStaticMarkup(createElement(QueryClientProvider, { client },
    createElement(MemoryRouter, null, createElement(TrainingPage))))
}

test('carregamento do treino reserva a silhueta do cabeçalho e dos dias', () => {
  const client = new QueryClient()
  try {
    const html = render(client)
    expect(html).toContain('aria-label="Carregando seu treino"')
    expect(html).toContain('aria-hidden="true"')
  } finally { client.clear() }
})

test('programa sem dias mostra vazio ilustrado e leva ao editor', () => {
  const client = new QueryClient()
  try {
    client.setQueryData(trainingKeys.active('ana'), { id: 'p1', name: 'Força', createdBy: 'ana', days: [] })
    client.setQueryData(trainingKeys.activeSession('ana'), null)
    client.setQueryData(keys.coaches('ana'), [])
    const html = render(client)
    expect(html).toContain('Adicione o primeiro dia')
    expect(html).toContain('href="/treino/editar/p1"')
    expect(html).toContain('<svg')
  } finally { client.clear() }
})
