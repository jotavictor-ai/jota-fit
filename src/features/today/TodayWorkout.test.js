import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { TodayTraining } from './TodayTraining'
import { trainingKeys } from '@/features/training/queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' } }) }))

const day = { id: 'a', name: 'Treino A', focus: 'Força', items: [{ id: 'i1', exerciseId: 'supino', ex: { name: 'Supino', tracking: 'weight_reps', primary: ['chest'], secondary: [] }, sets: 3, repMin: 8, repMax: 10, restSec: 90 }] }

function render(client) {
  return renderToStaticMarkup(createElement(QueryClientProvider, { client },
    createElement(MemoryRouter, null, createElement(TodayTraining, { today: '2026-12-06' }))))
}

test('herói do treino de hoje abre a sessão em um toque com intenção de iniciar', () => {
  const client = new QueryClient()
  try {
    client.setQueryData(trainingKeys.active('ana'), { id: 'p1', name: 'Semana', days: [day] })
    client.setQueryData(trainingKeys.activeSession('ana'), null)
    client.setQueryData(trainingKeys.stats('ana'), { totalSessions: 0, recent: [], calendar: {} })
    const html = render(client)
    expect(html).toContain('Treino de hoje')
    expect(html).toContain('Treino A')
    expect(html).toMatch(/>3<\/span> séries/)
    expect(html).toContain('href="/treino/sessao/a"')
    expect(html).toContain('Começar treino')
  } finally { client.clear() }
})
