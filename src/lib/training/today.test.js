import { describe, expect, test } from 'vitest'
import { nextDay, todayPlan } from './today.js'

const program = { id: 'p1', days: [{ id: 'dA', name: 'Treino A' }, { id: 'dB', name: 'Treino B' }, { id: 'dC', name: 'Treino C' }] }
const last = (dayId, extra = {}) => ({ id: 's1', dayId, dayName: dayId, date: '2026-10-14', programId: 'p1', ...extra })

describe('rotação do treino de hoje', () => {
  test('sem sessão: o primeiro dia', () => {
    expect(nextDay(program, null).id).toBe('dA')
  })

  test('o dia seguinte ao da última sessão, circular', () => {
    expect(nextDay(program, last('dA')).id).toBe('dB')
    expect(nextDay(program, last('dB')).id).toBe('dC')
    expect(nextDay(program, last('dC')).id).toBe('dA')
  })

  test('programa trocado ou dia apagado: volta para o primeiro', () => {
    expect(nextDay(program, last('dB', { programId: 'p0' })).id).toBe('dA')
    expect(nextDay(program, last('dZ')).id).toBe('dA')
  })

  test('programa sem dias: nada', () => {
    expect(nextDay({ id: 'p1', days: [] }, null)).toBeNull()
    expect(todayPlan({ program: null, stats: null, activeSession: null, today: '2026-10-15' })).toEqual({ kind: 'none' })
  })

  test('sessão em andamento tem prioridade: continuar treino', () => {
    const activeSession = { id: 'sx', dayId: 'dC' }
    expect(todayPlan({ program, stats: { lastSession: last('dA') }, activeSession, today: '2026-10-15' })).toEqual({ kind: 'continue', session: activeSession })
  })

  test('alternativo mais recente não altera a rotação do principal', () => {
    const lastSession = last('dAlt', { programId: 'alt_casa', date: '2026-10-15' })
    const stats = { lastSession, programs: { p1: { lastCompleted: last('dB') } } }
    expect(todayPlan({ program, stats, today: '2026-10-15' })).toMatchObject({ day: { id: 'dC' }, doneToday: lastSession })
    expect(todayPlan({ program, stats: { lastSession, lastByDay: { dB: { date: '2026-10-14' } } }, today: '2026-10-15' }).day.id).toBe('dC')
  })

  test('treinou hoje: mostra o próximo e o que foi feito', () => {
    const plan = todayPlan({ program, stats: { lastSession: last('dA', { date: '2026-10-15' }) }, activeSession: null, today: '2026-10-15' })
    expect(plan.kind).toBe('day')
    expect(plan.day.id).toBe('dB')
    expect(plan.doneToday).toMatchObject({ dayId: 'dA' })
    expect(todayPlan({ program, stats: { lastSession: last('dA') }, activeSession: null, today: '2026-10-15' }).doneToday).toBeNull()
  })
})
