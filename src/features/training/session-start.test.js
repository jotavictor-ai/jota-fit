import { describe, expect, test } from 'vitest'
import { canStartWorkout } from './session-start.js'

const program = { status: 'success' }
const day = { items: [{}] }

describe('iniciar um treino', () => {
  test.each([
    undefined,
    { status: 'pending', data: undefined },
    { status: 'success', data: undefined },
    { status: 'error', data: undefined },
    { status: 'error', data: null },
    { status: 'success', data: { id: 'atual' } },
  ])('não cria quando a consulta ativa não confirma ausência: %j', (active) => {
    expect(canStartWorkout(active, program, day)).toBe(false)
  })

  test('ausência conhecida permite começar, inclusive usando cache sem rede', () => {
    expect(canStartWorkout({ status: 'success', data: null, fetchStatus: 'paused' }, program, day)).toBe(true)
  })

  test('exige programa carregado e dia com exercícios', () => {
    const active = { status: 'success', data: null }
    expect(canStartWorkout(active, { status: 'error' }, day)).toBe(false)
    expect(canStartWorkout(active, program, { items: [] })).toBe(false)
  })

  test.each([['push', 'empurrar-cima'], ['pull', 'puxar-vertical'], ['legs', 'extensao-perna']])(
    'permite iniciar %s que tem apenas o degrau vinculado', (split, ladderTrack) => {
      const active = { status: 'success', data: null }
      expect(canStartWorkout(active, program, { split, ladderTrack, items: [] })).toBe(true)
    },
  )

  test('Pernas sem vínculo e sem exercícios continua indisponível', () => {
    expect(canStartWorkout({ status: 'success', data: null }, program, { split: 'legs', items: [] })).toBe(false)
  })
})
