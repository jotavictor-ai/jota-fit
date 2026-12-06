import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { SetList } from './SetList'

const base = {
  ex: { tracking: 'weight_reps', equipment: 'Barra' },
  exerciseId: 'supino',
  sets: [{ type: 'work', weightKg: 40, reps: 8, done: false }],
}

function render(done) {
  return renderToStaticMarkup(createElement(SetList, {
    exercise: { ...base, sets: [{ ...base.sets[0], done }] },
    index: 0,
    selected: null,
    onSelect: () => {}, onToggle: () => {}, onCycle: () => {}, onChange: () => {}, onAdd: () => {}, onRemove: () => {},
  }))
}

test('marcar e desmarcar série trocam o estado anunciado e o check visual', () => {
  const pending = render(false)
  const done = render(true)
  expect(pending).toContain('aria-label="Marcar série 1 como feita: 40 kg × 8"')
  expect(pending).toContain('aria-pressed="false"')
  expect(pending).toContain('data-shown="false"')
  expect(done).toContain('aria-label="Desmarcar série 1 (40 kg × 8)"')
  expect(done).toContain('aria-pressed="true"')
  expect(done).toContain('data-shown="true"')
})
