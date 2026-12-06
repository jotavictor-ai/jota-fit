import { describe, expect, test } from 'vitest'
import { resolveTodayTraining } from './today.js'

const pending = { isPending: true }
const success = (data) => ({ data, isSuccess: true })
const failure = (error) => ({ isError: true, error })
const day = { id: 'd1', name: 'Legs', items: [{ exerciseId: 'x' }] }
const program = { id: 'p1', days: [day] }
const session = { id: 's1', dayId: 'other', programId: 'alt_saved' }
const input = { program: success(program), stats: success(null), active: success(null), today: '2026-11-23' }

describe('startup do treino de Hoje', () => {
  test('sessão ativa ganha mesmo enquanto programa e stats carregam ou falham', () => {
    expect(resolveTodayTraining({ ...input, active: success(session), program: pending, stats: failure(new Error('stats')) }))
      .toEqual({ kind: 'continue', session })
  })
  test('sem confirmação de sessão ativa não oferece começo nem registro retroativo', () => {
    expect(resolveTodayTraining({ ...input, active: pending })).toEqual({ kind: 'loading-session' })
    const error = new Error('sem sinal')
    expect(resolveTodayTraining({ ...input, active: failure(error) }))
      .toEqual({ kind: 'error-session', error })
  })
  test('ausência confirmada permite começar normalmente; o programa segue bloqueando uma rotação desconhecida', () => {
    expect(resolveTodayTraining(input)).toEqual({ kind: 'day', day, doneToday: null })
    expect(resolveTodayTraining({ ...input, stats: pending })).toEqual({ kind: 'loading-training' })
    expect(resolveTodayTraining({ ...input, program: success(null), stats: pending })).toEqual({ kind: 'none' })
  })
  test('erro sem cópia do histórico não escolhe um dia de treino por engano', () => {
    const error = new Error('Sem histórico neste aparelho')
    expect(resolveTodayTraining({ ...input, stats: failure(error) })).toEqual({ kind: 'error-stats', error })
    expect(resolveTodayTraining({ ...input, stats: { ...failure(error), data: null } })).toEqual({ kind: 'day', day, doneToday: null })
  })
})
