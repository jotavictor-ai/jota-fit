import { describe, expect, test } from 'vitest'
import { markRecords } from './records.js'

const work = (weightKg, reps, extra = {}) => ({ type: 'work', weightKg, reps, done: true, ...extra })
const warmup = (weightKg, reps) => ({ type: 'warmup', weightKg, reps, done: true })
const kinds = (sets) => sets.map((set) => set.pr ?? [])

// Melhor de antes: 40 kg × 10 (e1RM 53,33), 1.120 kg de volume numa sessão.
const BEST = { weightKg: 40, reps: 10, volumeKg: 1120, e1rm: 53.33 }

describe('recordes (PR)', () => {
  test('primeira vez no exercício não é recorde', () => {
    const { sets, records } = markRecords([work(40, 10), work(45, 8)], null)
    expect(records).toEqual([])
    expect(kinds(sets)).toEqual([[], []])
  })

  test('carga acima do melhor marca a série que bateu', () => {
    const { sets, records } = markRecords([work(40, 8), work(42.5, 6)], BEST)
    expect(kinds(sets)).toEqual([[], ['weight']])
    expect(records).toContainEqual({ kind: 'weight', value: 42.5, before: 40 })
  })

  test('aquecimento não conta, nem pesado', () => {
    const { sets, records } = markRecords([warmup(60, 3), work(40, 8)], BEST)
    expect(kinds(sets)).toEqual([[], []])
    expect(records).toEqual([])
  })

  test('mais repetições na carga do recorde', () => {
    const { sets, records } = markRecords([work(40, 11)], BEST)
    expect(kinds(sets)[0]).toContain('reps')
    expect(records).toContainEqual({ kind: 'reps', value: 11, before: 10, weightKg: 40 })
  })

  test('o melhor sobe dentro da sessão: cada série que superou a anterior ganha o selo', () => {
    const { sets, records } = markRecords([work(42.5, 6), work(45, 5), work(42.5, 6)], BEST)
    expect(kinds(sets).map((list) => list.includes('weight'))).toEqual([true, true, false])
    expect(records.find((record) => record.kind === 'weight')).toEqual({ kind: 'weight', value: 45, before: 40 })
  })

  test('e1RM: Epley em trabalho/falha até 12 reps', () => {
    // 37,5 × 12 = 52,5 (não bate); 37,5 × 13 não entra; 45 × 4 = 51 (não bate); 42,5 × 8 = 53,83 (bate)
    const { sets, records } = markRecords([work(37.5, 12), work(37.5, 13), work(45, 4), work(42.5, 8)], { ...BEST, weightKg: 50 })
    expect(kinds(sets).map((list) => list.includes('e1rm'))).toEqual([false, false, false, true])
    expect(records).toContainEqual({ kind: 'e1rm', value: 53.83, before: 53.33 })
  })

  test('volume da sessão no exercício: recorde do exercício, sem selo em série', () => {
    const { sets, records } = markRecords([work(40, 10), work(40, 10), work(40, 10), work(40, 8)], BEST)
    // 400, 800, 1.200 (passou de 1.120), 1.520
    expect(kinds(sets)).toEqual([[], [], [], []])
    expect(records).toContainEqual({ kind: 'volume', value: 1520, before: 1120 })
    expect(markRecords([work(40, 10)], BEST).records).toEqual([])
  })

  test('série por fazer e drop não batem e1RM; drop conta no volume', () => {
    const { records } = markRecords([{ ...work(60, 10), done: false }, { ...work(42.5, 12), type: 'drop' }], { ...BEST, volumeKg: 400 })
    expect(records.map((record) => record.kind)).toEqual(['weight', 'volume'])
  })

  test('peso corporal: recorde de repetições', () => {
    const { records } = markRecords([{ type: 'work', reps: 16, done: true }], { weightKg: 0, reps: 15, volumeKg: 0 })
    expect(records).toEqual([{ kind: 'reps', value: 16, before: 15, weightKg: 0 }])
  })

  test('tempo e distância', () => {
    const { records } = markRecords([{ type: 'work', durationSec: 75, done: true }], { durationSec: 60 })
    expect(records).toEqual([{ kind: 'duration', value: 75, before: 60 }])
    expect(markRecords([{ type: 'work', distanceM: 5200, done: true }], { distanceM: 5000 }).records[0]).toMatchObject({ kind: 'distance', value: 5200 })
    // Corrida: mesma distância em mais tempo é mais lenta, não recorde.
    expect(markRecords([{ type: 'work', distanceM: 5000, durationSec: 1900, done: true }], { distanceM: 5000, durationSec: 1800 }).records).toEqual([])
  })

  test('desmarcar tira o selo (recalcula do zero)', () => {
    const marked = markRecords([work(45, 5)], BEST).sets
    const { sets } = markRecords([{ ...marked[0], done: false }], BEST)
    expect(sets[0].pr).toBeUndefined()
  })
})
