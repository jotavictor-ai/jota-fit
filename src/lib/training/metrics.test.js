import { describe, expect, test } from 'vitest'
import { epley, nextSetType, sessionTotals, setE1rm, setVolume, summarizeSets, topSet } from './metrics.js'

const work = (weightKg, reps, extra = {}) => ({ type: 'work', weightKg, reps, done: true, ...extra })
const warmup = (weightKg, reps) => ({ type: 'warmup', weightKg, reps, done: true })

describe('e1RM (Epley)', () => {
  test('carga × (1 + reps/30)', () => {
    expect(epley(100, 10)).toBe(133.33)
    expect(epley(40, 1)).toBe(41.33)
  })

  test('só trabalho e falha, até 12 reps, série feita', () => {
    expect(setE1rm(work(100, 10))).toBe(133.33)
    expect(setE1rm({ ...work(100, 10), type: 'failure' })).toBe(133.33)
    expect(setE1rm(work(100, 13))).toBeNull()
    expect(setE1rm(warmup(60, 10))).toBeNull()
    expect(setE1rm({ ...work(80, 8), type: 'drop' })).toBeNull()
    expect(setE1rm({ ...work(100, 5), done: false })).toBeNull()
    expect(setE1rm(work(0, 10))).toBeNull()
  })
})

describe('volume e totais', () => {
  test('aquecimento não conta em volume, séries nem reps', () => {
    expect(setVolume(warmup(20, 12))).toBe(0)
    expect(setVolume(work(40, 10))).toBe(400)
    expect(setVolume({ ...work(40, 10), done: false })).toBe(0)
    const summary = summarizeSets([warmup(20, 12), work(40, 10), work(40, 8), { ...work(30, 12), type: 'drop' }])
    expect(summary).toMatchObject({ sets: 3, reps: 30, volumeKg: 1080, topWeightKg: 40, topReps: 10, e1rm: 53.33 })
  })

  test('carga quebrada não acumula erro de ponto flutuante', () => {
    expect(summarizeSets([work(22.5, 3), work(0.1, 3), work(0.2, 3)]).volumeKg).toBe(68.4)
  })

  test('peso corporal: a melhor série é a de mais reps', () => {
    const summary = summarizeSets([{ type: 'work', reps: 12, done: true }, { type: 'work', reps: 15, done: true }])
    expect(summary).toMatchObject({ topWeightKg: 0, topReps: 15, volumeKg: 0, sets: 2, reps: 27 })
  })

  test('tempo e distância', () => {
    const plank = summarizeSets([{ type: 'work', durationSec: 45, done: true }, { type: 'work', durationSec: 60, done: true }])
    expect(plank).toMatchObject({ topDurationSec: 60, durationSec: 105 })
    expect(summarizeSets([{ type: 'work', distanceM: 5000, durationSec: 1800, done: true }]).topDistanceM).toBe(5000)
  })

  test('totais da sessão somam os exercícios', () => {
    const totals = sessionTotals([
      { sets: [warmup(20, 12), work(40, 10)] },
      { sets: [work(30, 10), { type: 'work', durationSec: 60, done: true }, { ...work(30, 10), done: false }] },
    ])
    expect(totals).toEqual({ volumeKg: 700, sets: 3, reps: 20, durationSec: 60 })
  })
})

describe('melhor série e tipo', () => {
  test('mais pesada; empate vai para mais reps; aquecimento e série por fazer ficam de fora', () => {
    expect(topSet([warmup(60, 5), work(40, 10), work(42.5, 6), work(42.5, 8)])).toMatchObject({ weightKg: 42.5, reps: 8 })
    expect(topSet([work(40, 10), { ...work(50, 5), done: false }])).toMatchObject({ weightKg: 40 })
    expect(topSet([{ type: 'work', weightKg: 40, reps: 10 }])).toMatchObject({ weightKg: 40 })
    expect(topSet([])).toBeNull()
  })

  test('toque no tipo alterna trabalho, aquecimento, drop e falha', () => {
    expect(nextSetType('work')).toBe('warmup')
    expect(nextSetType('warmup')).toBe('drop')
    expect(nextSetType('drop')).toBe('failure')
    expect(nextSetType('failure')).toBe('work')
  })
})
