import { describe, expect, test } from 'vitest'
import { nextSet, prefillSets, targetOf } from './prefill.js'

const TARGET = { sets: 4, repMin: 8, repMax: 10, loadKg: 40, restSec: 90 }

describe('pré-preenchimento das séries', () => {
  test('sem histórico: a meta do personal (carga e o mínimo da faixa)', () => {
    expect(prefillSets(TARGET, null, 'weight_reps')).toEqual(
      Array.from({ length: 4 }, () => ({ type: 'work', weightKg: 40, reps: 8, done: false })),
    )
  })

  test('sem carga prescrita: só as repetições', () => {
    expect(prefillSets({ sets: 2, repMin: 12, repMax: 12, restSec: 60 }, [], 'weight_reps')).toEqual([
      { type: 'work', reps: 12, done: false },
      { type: 'work', reps: 12, done: false },
    ])
  })

  test('com histórico: a série correspondente da última vez, com o tipo dela', () => {
    const last = [
      { type: 'work', weightKg: 42.5, reps: 10 },
      { type: 'work', weightKg: 42.5, reps: 9 },
      { type: 'drop', weightKg: 30, reps: 12 },
    ]
    expect(prefillSets({ ...TARGET, sets: 3 }, last, 'weight_reps')).toEqual([
      { type: 'work', weightKg: 42.5, reps: 10, done: false },
      { type: 'work', weightKg: 42.5, reps: 9, done: false },
      { type: 'drop', weightKg: 30, reps: 12, done: false },
    ])
  })

  test('aquecimento volta como estava e não ocupa vaga de série de trabalho', () => {
    const last = [
      { type: 'warmup', weightKg: 20, reps: 12 },
      { type: 'work', weightKg: 40, reps: 10 },
      { type: 'work', weightKg: 40, reps: 8 },
    ]
    const sets = prefillSets({ ...TARGET, sets: 2 }, last, 'weight_reps')
    expect(sets.map((set) => `${set.type}:${set.weightKg}x${set.reps}`)).toEqual(['warmup:20x12', 'work:40x10', 'work:40x8'])
  })

  test('personal aumentou as séries: as novas repetem a última feita', () => {
    const last = [
      { type: 'work', weightKg: 40, reps: 10 },
      { type: 'work', weightKg: 40, reps: 8 },
    ]
    const sets = prefillSets({ ...TARGET, sets: 4 }, last, 'weight_reps')
    expect(sets.map((set) => set.reps)).toEqual([10, 8, 8, 8])
    expect(sets.every((set) => set.type === 'work' && !set.done)).toBe(true)
  })

  test('personal diminuiu as séries: vale a prescrição', () => {
    const last = Array.from({ length: 5 }, () => ({ type: 'work', weightKg: 40, reps: 10 }))
    expect(prefillSets({ ...TARGET, sets: 3 }, last, 'weight_reps')).toHaveLength(3)
  })

  test('só os campos do tipo de registro', () => {
    expect(prefillSets({ sets: 2, durationSec: 45, restSec: 30 }, null, 'duration')).toEqual([
      { type: 'work', durationSec: 45, done: false },
      { type: 'work', durationSec: 45, done: false },
    ])
    expect(prefillSets({ sets: 1, repMin: 12, repMax: 15 }, [{ type: 'work', weightKg: 10, reps: 15 }], 'reps')).toEqual([
      { type: 'work', reps: 15, done: false },
    ])
  })

  test('série extra repete a última de trabalho', () => {
    const sets = [
      { type: 'work', weightKg: 40, reps: 10, done: true },
      { type: 'drop', weightKg: 30, reps: 12, done: true },
    ]
    expect(nextSet(sets, TARGET, 'weight_reps')).toEqual({ type: 'work', weightKg: 30, reps: 12, done: false })
    expect(nextSet([], TARGET, 'weight_reps')).toEqual({ type: 'work', weightKg: 40, reps: 8, done: false })
  })

  test('meta do item guarda o esquema do personal', () => {
    expect(targetOf({ sets: 4, repMin: 8, repMax: 10, loadKg: 40, restSec: 90, note: 'x' })).toEqual(TARGET)
    expect(targetOf({ sets: 1, durationSec: 1200, restSec: 0 })).toEqual({ sets: 1, durationSec: 1200, restSec: 0 })
  })

  test('Força e Músculo: bateu o topo da faixa em todas as séries pré-preenche +2,5 kg editável; sem block fica igual', () => {
    const forcaTarget = { sets: 3, repMin: 5, repMax: 8, restSec: 120 }
    const last = [
      { type: 'warmup', weightKg: 20, reps: 10 },
      { type: 'work', weightKg: 40, reps: 8 },
      { type: 'work', weightKg: 40, reps: 8 },
      { type: 'work', weightKg: 40, reps: 8 },
    ]
    expect(prefillSets(forcaTarget, last, 'weight_reps', { block: 'forca' })).toEqual([
      { type: 'warmup', weightKg: 20, reps: 10, done: false },
      { type: 'work', weightKg: 42.5, reps: 5, done: false },
      { type: 'work', weightKg: 42.5, reps: 5, done: false },
      { type: 'work', weightKg: 42.5, reps: 5, done: false },
    ])
    // Sem block (programa antigo ou do personal): repete exatamente a última sessão.
    expect(prefillSets(forcaTarget, last, 'weight_reps')).toEqual([
      { type: 'warmup', weightKg: 20, reps: 10, done: false },
      { type: 'work', weightKg: 40, reps: 8, done: false },
      { type: 'work', weightKg: 40, reps: 8, done: false },
      { type: 'work', weightKg: 40, reps: 8, done: false },
    ])
  })
})
