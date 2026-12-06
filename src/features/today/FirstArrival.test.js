import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { FirstArrival } from './FirstArrival'

const arrival = vi.hoisted(() => ({ state: 'ready' }))
vi.mock('@/features/intake/firstArrival', () => ({
  readArrival: () => arrival.state,
  updateArrival: vi.fn(),
}))
afterEach(() => { arrival.state = 'ready' })

test('primeira chegada explica as duas ações principais e abre cada destino', () => {
  const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(FirstArrival, { uid: 'ana' })))
  expect(html).toContain('Comece seu primeiro treino')
  expect(html).toContain('href="/treino/novo"')
  expect(html).toContain('Registre o que comeu')
  expect(html).toContain('href="/comida"')
})

test('a orientação não reaparece depois da primeira visita', () => {
  arrival.state = null
  const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(FirstArrival, { uid: 'ana' })))
  expect(html).toBe('')
})
