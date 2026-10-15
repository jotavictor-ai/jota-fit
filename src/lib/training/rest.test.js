import { describe, expect, test } from 'vitest'
import {
  adjustRest,
  formatRest,
  isRestDone,
  isRestPaused,
  pauseRest,
  restLeftMs,
  restoreRest,
  restProgress,
  resumeRest,
  startRest,
} from './rest.js'

const T0 = 1_760_522_400_000

describe('descanso por timestamp', () => {
  test('conta pelo relógio, não por tique: 1 min depois faltam 30 s de 90', () => {
    const rest = startRest(T0, 90)
    expect(rest).toMatchObject({ startedAt: T0, endsAt: T0 + 90_000, totalMs: 90_000, pausedLeftMs: null })
    expect(restLeftMs(rest, T0 + 60_000)).toBe(30_000)
    expect(formatRest(restLeftMs(rest, T0 + 60_000))).toBe('0:30')
    expect(restProgress(rest, T0 + 45_000)).toBe(0.5)
  })

  test('terminou: no fim ou depois; nunca negativo', () => {
    const rest = startRest(T0, 60)
    expect(isRestDone(rest, T0 + 59_999)).toBe(false)
    expect(isRestDone(rest, T0 + 60_000)).toBe(true)
    expect(restLeftMs(rest, T0 + 600_000)).toBe(0)
    expect(restProgress(rest, T0 + 600_000)).toBe(1)
  })

  test('pausa congela o que falta; retomar empurra o fim', () => {
    let rest = pauseRest(startRest(T0, 90), T0 + 30_000)
    expect(isRestPaused(rest)).toBe(true)
    expect(restLeftMs(rest, T0 + 500_000)).toBe(60_000)
    expect(isRestDone(rest, T0 + 500_000)).toBe(false)
    rest = resumeRest(rest, T0 + 500_000)
    expect(isRestPaused(rest)).toBe(false)
    expect(rest.endsAt).toBe(T0 + 560_000)
    expect(pauseRest(pauseRest(rest, T0), T0 + 1)).toEqual(pauseRest(rest, T0))
  })

  test('+15 s e −15 s mexem no fim e no total; não passa de zero', () => {
    let rest = startRest(T0, 60)
    rest = adjustRest(rest, T0 + 10_000, 15)
    expect(restLeftMs(rest, T0 + 10_000)).toBe(65_000)
    expect(rest.totalMs).toBe(75_000)
    rest = adjustRest(rest, T0 + 10_000, -15)
    expect(restLeftMs(rest, T0 + 10_000)).toBe(50_000)
    rest = adjustRest(startRest(T0, 60), T0 + 50_000, -15)
    expect(restLeftMs(rest, T0 + 50_000)).toBe(0)
    expect(isRestDone(rest, T0 + 50_000)).toBe(true)
  })

  test('±15 s com o descanso pausado', () => {
    const rest = adjustRest(pauseRest(startRest(T0, 60), T0 + 20_000), T0 + 99_000, 15)
    expect(restLeftMs(rest, T0 + 999_000)).toBe(55_000)
  })

  test('mostra arredondando para cima', () => {
    expect(formatRest(200)).toBe('0:01')
    expect(formatRest(90_000)).toBe('1:30')
    expect(formatRest(0)).toBe('0:00')
  })

  test('recarregar a página: volta do armazenamento, descartando lixo e descanso velho', () => {
    const saved = JSON.parse(JSON.stringify(startRest(T0, 90, { next: { index: 1 } })))
    expect(restoreRest(saved, T0 + 30_000)).toEqual(saved)
    expect(restLeftMs(restoreRest(saved, T0 + 30_000), T0 + 30_000)).toBe(60_000)
    expect(restoreRest(saved, T0 + 90_000 + 61_000)).toBeNull()
    expect(restoreRest({ endsAt: 'x' }, T0)).toBeNull()
    expect(restoreRest(null, T0)).toBeNull()
    expect(restoreRest(pauseRest(saved, T0 + 1000), T0 + 9_999_999)).not.toBeNull()
  })
})
