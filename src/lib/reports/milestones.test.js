import { describe, expect, test } from 'vitest'
import { addDays } from '../training/dates.js'
import { applyToTrainingStats } from '../training/stats.js'
import { currentMilestone, dismissMilestone, milestonesFor, programCycles, readDismissed } from './milestones.js'

const TODAY = '2026-10-15' // quinta, semana W42

const program = {
  id: 'p1',
  name: 'Hipertrofia ABC',
  days: [
    { id: 'dA', name: 'Treino A', items: [{ id: 'i1' }] },
    { id: 'dB', name: 'Treino B', items: [{ id: 'i2' }] },
    { id: 'dC', name: 'Treino C', items: [{ id: 'i3' }] },
    { id: 'vazio', name: 'Descanso ativo', items: [] },
  ],
}

// Sessões em `dates`, girando A, B, C.
function stats(dates, { programId = 'p1' } = {}) {
  let out = null
  dates.forEach((date, index) => {
    const dayId = ['dA', 'dB', 'dC'][index % 3]
    out = applyToTrainingStats(out, { id: `s${index}`, programId, dayId, dayName: dayId, date, totals: { volumeKg: 0, sets: 10, reps: 80, durationSec: 0 }, prs: [] }, TODAY, { programDays: 3 })
  })
  return out
}

// Segunda, quarta e sexta de `weeks` semanas, terminando na semana passada (W41).
function weeksOfTraining(weeks, extra = []) {
  const dates = []
  for (let week = weeks; week >= 1; week -= 1) {
    const monday = addDays('2026-10-12', -7 * week)
    dates.push(monday, addDays(monday, 2), addDays(monday, 4))
  }
  return [...dates, ...extra]
}

describe('programa completo', () => {
  test('ciclos = vezes que todos os dias foram feitos (dia vazio não conta)', () => {
    expect(programCycles(program, stats(weeksOfTraining(4)).programs.p1)).toBe(4)
    expect(programCycles(program, stats(weeksOfTraining(4).slice(0, 11)).programs.p1)).toBe(3)
    expect(programCycles(program, null)).toBe(0)
    expect(programCycles({ days: [] }, { counts: {} })).toBe(0)
  })

  test('marco a cada 4 ciclos, com os treinos do programa e desde quando', () => {
    const at4 = milestonesFor({ training: stats(weeksOfTraining(4)), program, today: TODAY })
    expect(at4[0]).toEqual({ id: 'programa:p1:4', kind: 'program', cycles: 4, sessions: 12, since: '2026-09-14', programName: 'Hipertrofia ABC' })
    const at5 = milestonesFor({ training: stats(weeksOfTraining(5)), program, today: TODAY })
    expect(at5.find((item) => item.kind === 'program')).toBeUndefined()
    // Sessões de outro programa não contam para este.
    expect(milestonesFor({ training: stats(weeksOfTraining(4), { programId: 'p2' }), program, today: TODAY }).find((item) => item.kind === 'program')).toBeUndefined()
  })
})

describe('sequência de semanas', () => {
  test('marco em 4 semanas seguidas (terminando na passada enquanto esta não tem treino)', () => {
    const list = milestonesFor({ training: stats(weeksOfTraining(4).slice(0, 10)), program, today: TODAY })
    expect(list).toEqual([{ id: 'sequencia:2026-W38:4', kind: 'streak', weeks: 4, trainedDays: 10, since: '2026-09-14' }])
  })

  test('treinou nesta semana: a sequência inclui ela (5 semanas não é marco; 8 é)', () => {
    expect(milestonesFor({ training: stats(weeksOfTraining(4, ['2026-10-13']).slice(1)), program, today: TODAY }).filter((item) => item.kind === 'streak')).toEqual([])
    const eight = milestonesFor({ training: stats(weeksOfTraining(7, ['2026-10-13']).slice(1)), program, today: TODAY })
    expect(eight.find((item) => item.kind === 'streak')).toMatchObject({ id: 'sequencia:2026-W35:8', weeks: 8 })
  })
})

describe('um card por vez e dispensar', () => {
  test('programa antes de sequência; dispensado não volta, o próximo aparece', () => {
    const args = { training: stats(weeksOfTraining(4)), program, today: TODAY }
    expect(currentMilestone(args).kind).toBe('program')
    expect(currentMilestone(args, ['programa:p1:4']).kind).toBe('streak')
    expect(currentMilestone(args, ['programa:p1:4', 'sequencia:2026-W38:4'])).toBeNull()
    expect(currentMilestone({ training: null, program: null, today: TODAY })).toBeNull()
  })

  test('dispensados ficam no aparelho, por usuário', () => {
    const store = new Map()
    const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }
    expect(readDismissed('ana', storage)).toEqual([])
    dismissMilestone('ana', 'programa:p1:4', storage)
    dismissMilestone('ana', 'programa:p1:4', storage)
    expect(readDismissed('ana', storage)).toEqual(['programa:p1:4'])
    expect(readDismissed('beto', storage)).toEqual([])
    store.set('jotafit:marcos-dispensados:ana', '{quebrado')
    expect(readDismissed('ana', storage)).toEqual([])
  })
})
