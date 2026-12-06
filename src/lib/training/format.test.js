import { describe, expect, test } from 'vitest'
import { formatClock, formatDelta, formatDuration, formatPercent, formatRecordBefore, formatRecordValue, formatSet, formatVolume, headline } from './format.js'

describe('números do treino em pt-BR', () => {
  test('volume, duração e cronômetro', () => {
    expect(formatVolume(8240)).toBe('8.240 kg')
    expect(formatVolume(62.5)).toBe('62,5 kg')
    expect(formatDuration(3120)).toBe('52 min')
    expect(formatDuration(3900)).toBe('1 h 05 min')
    // A asserção anterior fixava o travessão proibido na interface para uma duração ausente.
    expect(formatDuration(null)).toBe('–')
    expect(formatClock(754_000)).toBe('12:34')
    expect(formatClock(3_723_000)).toBe('1:02:03')
  })

  test('série por tipo de registro', () => {
    expect(formatSet({ weightKg: 42.5, reps: 8 }, 'weight_reps')).toBe('42,5 kg × 8')
    expect(formatSet({ reps: 12 }, 'weight_reps')).toBe('12 reps')
    expect(formatSet({ reps: 1 }, 'reps')).toBe('1 rep')
    expect(formatSet({ durationSec: 45 }, 'duration')).toBe('45 s')
    expect(formatSet({ distanceM: 1500, durationSec: 480 }, 'distance')).toBe('1,5 km em 8 min')
    expect(headline({ weightKg: 40, reps: 10 }, 'weight_reps')).toEqual({ value: '40', unit: 'kg' })
    expect(headline(null, 'weight_reps')).toBeNull()
  })

  test('selo de evolução e porcentagem', () => {
    expect(formatDelta(2.5, 'topWeightKg')).toBe('+2,5 kg')
    expect(formatDelta(-1, 'topReps')).toBe('−1 rep')
    expect(formatDelta(15, 'topDurationSec')).toBe('+15 s')
    expect(formatPercent(12.5)).toBe('+12,5%')
    expect(formatPercent(-3)).toBe('−3%')
  })

  test('recordes', () => {
    expect(formatRecordValue({ kind: 'weight', value: 45 })).toBe('45 kg')
    expect(formatRecordValue({ kind: 'reps', value: 11, weightKg: 40 })).toBe('11 reps com 40 kg')
    expect(formatRecordValue({ kind: 'e1rm', value: 56.33 })).toBe('56,3 kg')
    expect(formatRecordValue({ kind: 'volume', value: 1520 })).toBe('1.520 kg')
    expect(formatRecordBefore({ kind: 'weight', value: 45, before: 42.5 })).toBe('42,5 kg')
    expect(formatRecordBefore({ kind: 'weight', value: 45, before: 0 })).toBeNull()
  })
})
