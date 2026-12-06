import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { MusclesReport } from './MusclesReport'

test.each([true, false])('o atalho do relatório muscular vazio acompanha a permissão do dono (%s)', (own) => {
  const html = renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(MusclesReport, { own, period: { id: 'geral' } })))
  expect(html).toContain('Nenhuma série')
  expect(html.includes('href="/treino"')).toBe(own)
})
