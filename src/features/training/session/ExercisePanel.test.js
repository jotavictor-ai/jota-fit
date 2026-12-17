import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { LastTime } from './ExercisePanel'

const exercise = { target: { sets: 4, repMin: 8, repMax: 10, loadKg: 42.5 }, ex: { tracking: 'weight_reps' } }
const stats = { last: { date: '2026-12-04', sets: [
  { type: 'work', weightKg: 40, reps: 8 },
  { type: 'work', weightKg: 40, reps: 8 },
  { type: 'work', weightKg: 40, reps: 8 },
] }, history: [] }

function markup(currentStats = stats) {
  return renderToStaticMarkup(createElement(LastTime, { stats: currentStats, exercise, tracking: 'weight_reps', today: '2026-12-06' }))
}

test('a sessão mostra os degraus reais de séries e carga entre a última vez e a meta', () => {
  const html = markup()
  expect(html).toContain('Escadinha do treino')
  expect(html).toContain('3 séries')
  expect(html).toContain('40 kg × 8')
  expect(html).toContain('Meta de hoje')
  expect(html).toContain('4 × 8–10')
  expect(html).toContain('42,5 kg')
})

test('sem histórico, mostra só o primeiro degrau sem fingir progressão', () => {
  const html = markup({ last: null })
  expect(html).toContain('Primeira vez neste exercício')
  expect(html).not.toContain('Escadinha do treino')
})

test('em Força ou Músculo, bater o topo da faixa em todas mostra Sobe a carga com +2,5 kg', () => {
  const forcaExercise = { block: 'forca', target: { sets: 3, repMin: 5, repMax: 8 }, ex: { tracking: 'weight_reps' } }
  const html = renderToStaticMarkup(createElement(LastTime, { stats, exercise: forcaExercise, tracking: 'weight_reps', today: '2026-12-06' }))
  expect(html).toContain('Sobe a carga')
  expect(html).toContain('42,5 kg')

  const legacyHtml = renderToStaticMarkup(createElement(LastTime, { stats, exercise: { ...forcaExercise, block: undefined }, tracking: 'weight_reps', today: '2026-12-06' }))
  expect(legacyHtml).not.toContain('Sobe a carga')
})
