import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { startRest } from '@/lib/training/rest'
import { RestOverlay } from './RestOverlay'

const exercises = [
  { ex: { name: 'Remada' }, sets: [{ done: false }, { done: true }, { done: true }] },
  { ex: { name: 'Agachamento' }, sets: [{ done: false }] },
]

function markup(next) {
  const rest = startRest(Date.now(), 90, { next })
  return renderToStaticMarkup(createElement(RestOverlay, { rest, exercises, controls: {}, nextLabel: 'Série seguinte' }))
}

test('o descanso confirma as séries já feitas no exercício de origem, mesmo fora de ordem ou em bi-set', () => {
  const html = markup({ from: 0, index: 1, setIndex: 0 })
  expect(html).toContain('Remada')
  expect(html).toContain('2 de 3 séries feitas')
  expect(html).toContain('Série seguinte')
})

test('um descanso antigo sem origem ou um exercício sem série feita não anuncia registro', () => {
  for (const next of [undefined, { from: 9 }, { from: 1, index: 0 }]) {
    const html = markup(next)
    expect(html).not.toContain('séries feitas')
    expect(html).not.toContain('série feita')
    expect(html).toContain('Pular descanso')
  }
})
