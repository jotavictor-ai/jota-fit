import { describe, expect, test } from 'vitest'
import { loadProgression } from './progression.js'

const forcaTarget = { sets: 3, repMin: 5, repMax: 8, restSec: 120 }
const musculoTarget = { sets: 3, repMin: 8, repMax: 12, restSec: 60 }

describe('progressão por faixa (Força e Músculo)', () => {
  test('Força: bateu o topo (8 reps) em todas as séries -> sugere +2,5 kg e volta ao piso (5 reps)', () => {
    const lastSets = [
      { type: 'warmup', weightKg: 20, reps: 10 },
      { type: 'work', weightKg: 40, reps: 8 },
      { type: 'work', weightKg: 40, reps: 8 },
      { type: 'work', weightKg: 40, reps: 9 },
    ]
    expect(loadProgression({ target: forcaTarget, lastSets, tracking: 'weight_reps', block: 'forca' })).toEqual({
      lastWeightKg: 40,
      nextWeightKg: 42.5,
      stepKg: 2.5,
      repMin: 5,
      repMax: 8,
      sets: 3,
    })
  })

  test('Músculo: bateu 12 em todas as séries -> sugere +2,5 kg e volta a 8 reps', () => {
    const lastSets = [
      { type: 'work', weightKg: 12.5, reps: 12 },
      { type: 'work', weightKg: 12.5, reps: 12 },
      { type: 'work', weightKg: 12.5, reps: 12 },
    ]
    expect(loadProgression({ target: musculoTarget, lastSets, tracking: 'weight_reps', block: 'musculo' })).toEqual({
      lastWeightKg: 12.5,
      nextWeightKg: 15,
      stepKg: 2.5,
      repMin: 8,
      repMax: 12,
      sets: 3,
    })
  })

  test('não sugere se faltou 1 rep em uma série ou se fez menos séries que a meta', () => {
    expect(loadProgression({
      target: forcaTarget,
      lastSets: [
        { type: 'work', weightKg: 40, reps: 8 },
        { type: 'work', weightKg: 40, reps: 8 },
        { type: 'work', weightKg: 40, reps: 7 },
      ],
      tracking: 'weight_reps',
      block: 'forca',
    })).toBeNull()

    expect(loadProgression({
      target: forcaTarget,
      lastSets: [
        { type: 'work', weightKg: 40, reps: 8 },
        { type: 'work', weightKg: 40, reps: 8 },
      ],
      tracking: 'weight_reps',
      block: 'forca',
    })).toBeNull()
  })

  test('não sugere em Skill, Core, itens sem block ou exercícios sem carga', () => {
    const allTop = Array.from({ length: 3 }, () => ({ type: 'work', weightKg: 40, reps: 8 }))
    expect(loadProgression({ target: forcaTarget, lastSets: allTop, tracking: 'weight_reps', block: 'skill' })).toBeNull()
    expect(loadProgression({ target: forcaTarget, lastSets: allTop, tracking: 'weight_reps', block: 'core' })).toBeNull()
    expect(loadProgression({ target: forcaTarget, lastSets: allTop, tracking: 'weight_reps', block: undefined })).toBeNull()
    expect(loadProgression({ target: forcaTarget, lastSets: allTop, tracking: 'reps', block: 'forca' })).toBeNull()
    expect(loadProgression({
      target: forcaTarget,
      lastSets: Array.from({ length: 3 }, () => ({ type: 'work', weightKg: 0, reps: 8 })),
      tracking: 'weight_reps',
      block: 'forca',
    })).toBeNull()
  })

  test('respeita o teto de 999 kg sem ultrapassar', () => {
    const nearMax = Array.from({ length: 3 }, () => ({ type: 'work', weightKg: 998, reps: 8 }))
    expect(loadProgression({ target: forcaTarget, lastSets: nearMax, tracking: 'weight_reps', block: 'forca' })).toMatchObject({
      lastWeightKg: 998,
      nextWeightKg: 999,
      stepKg: 1,
    })
    const atMax = Array.from({ length: 3 }, () => ({ type: 'work', weightKg: 999, reps: 8 }))
    expect(loadProgression({ target: forcaTarget, lastSets: atMax, tracking: 'weight_reps', block: 'forca' })).toBeNull()
  })
})
