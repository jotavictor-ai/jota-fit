import { describe, expect, test } from 'vitest'
import { applyWeight } from '../food/weight.js'
import { weightReport } from './body.js'
import { periodOf } from './training.js'

const TODAY = '2026-10-15'

function stats(entries) {
  return entries.reduce((acc, [date, weightKg]) => applyWeight(acc, { date, weightKg }), null)
}

describe('peso no período', () => {
  const body = stats([
    ['2026-09-01', 84.2],
    ['2026-09-20', 83.4],
    ['2026-10-06', 82.9],
    ['2026-10-13', 82.1],
    ['2026-10-15', 81.8],
  ])

  test('Semana: variação desde o último registro antes da semana; o gráfico começa nele', () => {
    const week = weightReport(body, periodOf('semana', TODAY), TODAY)
    expect(week.entries.map((entry) => entry.date)).toEqual(['2026-10-13', '2026-10-15'])
    expect(week.base).toEqual({ date: '2026-10-06', weightKg: 82.9 })
    expect(week.delta).toBe(-1.1)
    expect(week.chart.map((entry) => entry.date)).toEqual(['2026-10-06', '2026-10-13', '2026-10-15'])
  })

  test('Mês e Geral (desde o primeiro peso)', () => {
    expect(weightReport(body, periodOf('mes', TODAY), TODAY)).toMatchObject({ delta: -1.6, base: { date: '2026-09-20' } })
    const all = weightReport(body, periodOf('geral', TODAY), TODAY)
    expect(all).toMatchObject({ delta: -2.4, base: { date: '2026-09-01' }, last: { date: '2026-10-15' } })
    expect(all.chart).toHaveLength(5)
  })

  test('sem registro antes do período e só um dentro: sem variação; sem nada: vazio', () => {
    const one = stats([['2026-10-14', 80]])
    expect(weightReport(one, periodOf('semana', TODAY), TODAY)).toMatchObject({ delta: null, base: null, last: { weightKg: 80 } })
    expect(weightReport(null, periodOf('mes', TODAY), TODAY)).toEqual({ entries: [], chart: [], last: null, base: null, delta: null })
    // Semana sem pesagem: nada no período, mas o último peso continua sendo o atual (a tela mostra).
    expect(weightReport(body, periodOf('semana', '2026-10-22'), '2026-10-22')).toMatchObject({ entries: [], last: null })
  })
})
