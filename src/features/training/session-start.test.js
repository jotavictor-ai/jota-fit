import { QueryClient } from '@tanstack/react-query'
import { describe, expect, test, vi } from 'vitest'
import { createSessionDoc, getExerciseStatsMany, newSessionId } from '@/lib/training/store'
import { canStartWorkout, startDaySession } from './session-start.js'
import { trainingKeys } from './queries'

vi.mock('@/lib/training/store', async (importOriginal) => ({
  ...await importOriginal(),
  createSessionDoc: vi.fn(),
  getExerciseStatsMany: vi.fn(),
  newSessionId: vi.fn(),
}))

function deferred() {
  let reject
  const promise = new Promise((_, fail) => { reject = fail })
  return { promise, reject }
}

const program = { status: 'success' }
const day = { items: [{}] }

describe('iniciar um treino', () => {
  test('recusa tardia retira sessão criada só no cache e avisa o aluno', async () => {
    vi.useFakeTimers()
    const client = new QueryClient()
    const write = deferred()
    vi.mocked(getExerciseStatsMany).mockResolvedValue({})
    vi.mocked(newSessionId).mockReturnValue('sessao-1')
    vi.mocked(createSessionDoc).mockReturnValue(write.promise)
    client.setQueryData(trainingKeys.activeSession('ana'), null)
    const savedDay = { id: 'dia-1', name: 'Treino A', items: [{ id: 'item-1', exerciseId: 'supino', ex: { name: 'Supino', tracking: 'reps' }, sets: 1, repMin: 8, repMax: 8 }] }
    try {
      const pending = startDaySession({ uid: 'ana', program: { id: 'programa-1', name: 'Força' }, savedDay, queryClient: client })
      await vi.advanceTimersByTimeAsync(600)
      await expect(pending).resolves.toMatchObject({ id: 'sessao-1', status: 'active' })
      write.reject(Object.assign(new Error('Recusado'), { code: 'permission-denied' }))
      await Promise.resolve()
      expect(client.getQueryData(trainingKeys.activeSession('ana'))).toBeNull()
      expect(client.getQueryData(['trainingWriteIssue', 'ana'])).toMatchObject({ sessionId: 'sessao-1', operation: 'start' })
    } finally {
      client.clear()
      vi.useRealTimers()
    }
  })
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

  test('dia em 4 blocos com itens prontos permite iniciar sem depender de split', () => {
    const active = { status: 'success', data: null }
    const blockedDay = {
      id: 'dA',
      name: 'Treino A',
      ladderTrack: 'empurrar-frente',
      items: [{ id: 'i1', exerciseId: 'push-up', block: 'skill', ex: { name: 'Flexão', tracking: 'reps' }, sets: 3, repMin: 10, repMax: 10 }],
    }
    expect(canStartWorkout(active, program, blockedDay)).toBe(true)
  })
})
