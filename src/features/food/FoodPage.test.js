import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { emptyDay } from '@/lib/food/day'
import { localDateKey } from '@/lib/training/dates'
import { FoodPage } from './FoodPage'
import { foodKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'aluna' } }) }))

function renderDay(day) {
  const client = new QueryClient()
  client.setQueryData(foodKeys.day('aluna', localDateKey()), day)
  client.setQueryData(foodKeys.profile('aluna'), null)
  try {
    return renderToStaticMarkup(createElement(QueryClientProvider, { client },
      createElement(MemoryRouter, { initialEntries: ['/comida'] }, createElement(FoodPage))))
  } finally {
    client.clear()
  }
}

test('dia incompleto mantém o lançamento disponível e não apresenta totais de comida ou água', () => {
  const html = renderDay({ ...emptyDay(localDateKey()), unknown: true, waterMl: 250 })
  expect(html).toContain('Totais do dia indisponíveis')
  expect(html).toContain('Total de água indisponível')
  expect(html).not.toContain('aria-label="Resumo do dia"')
  expect(html).toContain('Registrar alimento')
})

test('dia vazio confirmado apresenta o resumo e o volume de água conhecido', () => {
  const html = renderDay(null)
  expect(html).toContain('aria-label="Resumo do dia"')
  expect(html).toContain('0 ml de água')
  expect(html).not.toContain('Totais do dia indisponíveis')
})
