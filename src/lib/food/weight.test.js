import { describe, expect, test } from 'vitest'
import { addDays } from '../training/dates.js'
import {
  RECENT_MAX,
  applyWeight,
  cleanWeight,
  formatDelta,
  formatRate,
  movingAverage,
  needsOlderFirst,
  removeWeight,
  suspiciousJump,
  trendSeries,
  weeklyRate,
} from './weight.js'

// Um registro por dia a partir de `start`, caindo `perDay` kg por dia.
function series(start, count, startKg, perDay) {
  return Array.from({ length: count }, (_, index) => ({ date: addDays(start, index), weightKg: Math.round((startKg + perDay * index) * 10) / 10 }))
}

describe('tendência e ritmo semanal', () => {
  test('média móvel de 7 dias até a data (inclusive)', () => {
    const entries = [
      { date: '2026-10-01', weightKg: 90 },
      { date: '2026-10-08', weightKg: 84 },
      { date: '2026-10-10', weightKg: 83 },
      { date: '2026-10-14', weightKg: 82 },
    ]
    expect(movingAverage(entries, '2026-10-14')).toBe(83)
    expect(movingAverage(entries, '2026-10-07')).toBe(90)
    expect(movingAverage(entries, '2026-09-30')).toBeNull()
  })

  test('linha de tendência suaviza a oscilação do dia', () => {
    const entries = [
      { date: '2026-10-10', weightKg: 82 },
      { date: '2026-10-11', weightKg: 83.4 },
      { date: '2026-10-12', weightKg: 82.2 },
    ]
    expect(trendSeries(entries).map((entry) => entry.weightKg)).toEqual([82, 82.7, 82.53])
  })

  test('perdendo 0,4 kg por semana em linha reta', () => {
    expect(weeklyRate(series('2026-09-17', 28, 85, -0.4 / 7))).toBeCloseTo(-0.4, 1)
  })

  test('registros esparsos (1 por semana) também dão ritmo', () => {
    const weekly = [0, 7, 14, 21].map((days, index) => ({ date: addDays('2026-09-20', days), weightKg: 84 - index * 0.5 }))
    expect(weeklyRate(weekly)).toBe(-0.5)
  })

  test('menos de uma semana de registros: sem ritmo', () => {
    expect(weeklyRate([{ date: '2026-10-10', weightKg: 82 }])).toBeNull()
    expect(weeklyRate(series('2026-10-10', 5, 82, -0.1))).toBeNull()
  })

  test('só os últimos 28 dias contam', () => {
    const old = { date: '2026-06-01', weightKg: 100 }
    expect(weeklyRate([old, ...series('2026-09-17', 28, 85, 0)])).toBe(0)
  })
})

describe('stats/body', () => {
  test('primeiro registro: atual, inicial e tendência iguais; sem ritmo ainda', () => {
    expect(applyWeight(null, { date: '2026-10-15', weightKg: 82.44 })).toEqual({
      last: { date: '2026-10-15', weightKg: 82.4 },
      first: { date: '2026-10-15', weightKg: 82.4 },
      recent: [{ date: '2026-10-15', weightKg: 82.4 }],
      trendKg: 82.4,
      weeklyRateKg: null,
    })
  })

  test('corrigir o peso do mesmo dia substitui; registrar dia antigo vira o inicial', () => {
    let stats = applyWeight(null, { date: '2026-10-10', weightKg: 83 })
    stats = applyWeight(stats, { date: '2026-10-15', weightKg: 82.4 })
    stats = applyWeight(stats, { date: '2026-10-15', weightKg: 82.1 })
    expect(stats.recent).toHaveLength(2)
    expect(stats.last).toEqual({ date: '2026-10-15', weightKg: 82.1 })
    stats = applyWeight(stats, { date: '2026-10-01', weightKg: 85 })
    expect(stats.first).toEqual({ date: '2026-10-01', weightKg: 85 })
    expect(stats.last.date).toBe('2026-10-15')
    expect(stats.recent.map((entry) => entry.date)).toEqual(['2026-10-01', '2026-10-10', '2026-10-15'])
  })

  test('guarda só os últimos 90, mas o inicial continua o primeiro de todos', () => {
    let stats = null
    for (const entry of series('2026-06-01', 100, 90, -0.05)) stats = applyWeight(stats, entry)
    expect(stats.recent).toHaveLength(RECENT_MAX)
    expect(stats.first).toEqual({ date: '2026-06-01', weightKg: 90 })
    expect(stats.recent[0].date).toBe('2026-06-11')
    expect(stats.weeklyRateKg).toBeCloseTo(-0.35, 1)
  })

  test('excluir recalcula atual, inicial e tendência', () => {
    let stats = null
    for (const entry of [
      { date: '2026-10-01', weightKg: 85 },
      { date: '2026-10-08', weightKg: 84 },
      { date: '2026-10-15', weightKg: 83 },
    ]) {
      stats = applyWeight(stats, entry)
    }
    const withoutLast = removeWeight(stats, '2026-10-15')
    expect(withoutLast.last).toEqual({ date: '2026-10-08', weightKg: 84 })
    const withoutFirst = removeWeight(stats, '2026-10-01')
    expect(withoutFirst.first).toEqual({ date: '2026-10-08', weightKg: 84 })
    const empty = ['2026-10-01', '2026-10-08', '2026-10-15'].reduce((acc, date) => removeWeight(acc, date), stats)
    expect(empty).toEqual({ last: null, first: null, recent: [], trendKg: null, weeklyRateKg: null })
  })

  test('com 90 cheios, excluir o inicial pede o próximo mais antigo ao servidor', () => {
    let stats = null
    for (const entry of series('2026-06-01', 100, 90, -0.05)) stats = applyWeight(stats, entry)
    expect(needsOlderFirst(stats, '2026-06-01')).toBe(true)
    expect(needsOlderFirst(stats, '2026-09-08')).toBe(false)
    const next = removeWeight(stats, '2026-06-01', { nextFirst: { date: '2026-06-02', weightKg: 90 } })
    expect(next.first).toEqual({ date: '2026-06-02', weightKg: 90 })
  })
})

describe('erro de digitação', () => {
  test('ritmo fica na faixa das regras (±20 kg/semana) mesmo com um peso absurdo', () => {
    let stats = applyWeight(null, { date: '2026-10-01', weightKg: 82 })
    stats = applyWeight(stats, { date: '2026-10-07', weightKg: 28.2 })
    stats = applyWeight(stats, { date: '2026-10-08', weightKg: 82 })
    expect(Math.abs(stats.weeklyRateKg)).toBeLessThanOrEqual(20)
  })

  test('diferença de 5 kg ou mais para o último pede conferência', () => {
    expect(suspiciousJump(82, 28.2)).toBe(true)
    expect(suspiciousJump(82, 81.6)).toBe(false)
    expect(suspiciousJump(null, 82)).toBe(false)
  })
})

describe('texto', () => {
  test('peso com 1 casa, ritmo com sinal e unidade', () => {
    expect(cleanWeight('82,47')).toBe(82.5)
    expect(cleanWeight(10)).toBeNull()
    expect(cleanWeight('')).toBeNull()
    expect(formatRate(-0.42)).toBe('−0,4 kg/semana')
    expect(formatRate(0.2)).toBe('+0,2 kg/semana')
    expect(formatRate(0.01)).toBe('estável')
    expect(formatRate(null)).toBeNull()
    expect(formatDelta(-2.6)).toBe('−2,6 kg')
  })
})
