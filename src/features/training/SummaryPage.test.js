import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, test, vi } from 'vitest'
import { SummaryPage } from './SummaryPage'
import { trainingKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' } }) }))

test('resumo reconciliado como sessão ativa convida a continuar sem anunciar conclusão', () => {
  const client = new QueryClient()
  client.setQueryData(trainingKeys.session('ana', 's1'), { id: 's1', dayId: 'dia-1', status: 'active' })
  try {
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, { initialEntries: ['/treino/resumo/s1'] },
        createElement(Routes, null, createElement(Route, { path: '/treino/resumo/:sessionId', element: createElement(SummaryPage) })))))
    expect(html.includes('Treino continua em andamento')).toBe(true)
    expect(html.includes('/treino/sessao/dia-1')).toBe(true)
    expect(html.includes('Treino concluído')).toBe(false)
  } finally {
    client.clear()
  }
})

test('gravação ainda enfileirada descreve confirmação pendente no resumo', () => {
  const client = new QueryClient()
  client.setQueryData(trainingKeys.session('ana', 's1'), {
    id: 's1', dayId: 'dia-1', dayName: 'Treino A', date: '2026-12-06', status: 'done',
    startedAt: 1000, finishedAt: 2000, durationSec: 1, exercises: [], prs: [], muscles: [], totals: { volumeKg: 0, sets: 0, reps: 0 },
  })
  try {
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, { initialEntries: [{ pathname: '/treino/resumo/s1', state: { fresh: true, queued: true } }] },
        createElement(Routes, null, createElement(Route, { path: '/treino/resumo/:sessionId', element: createElement(SummaryPage) })))))
    expect(html.includes('Aguardando confirmação do servidor')).toBe(true)
    expect(html.includes('Treino concluído')).toBe(false)
  } finally {
    client.clear()
  }
})
