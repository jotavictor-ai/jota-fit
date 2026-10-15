import { describe, expect, test } from 'vitest'
import { applyToTrainingStats } from '../training/stats.js'
import { MISSING_AFTER_DAYS, daysAgoLabel, idleDays, sortStudents, studentSummary } from './panel.js'

const TODAY = '2026-10-15' // quinta

function training(dates, { programDays = 4, dayName = 'Treino B' } = {}) {
  let stats = null
  dates.forEach((date, index) => {
    const session = { id: `s${index}`, programId: 'p1', dayId: `d${index % 4}`, dayName, date, durationSec: 3000, totals: { volumeKg: 1000, sets: 12, reps: 100, durationSec: 0 }, prs: [] }
    stats = applyToTrainingStats(stats, session, TODAY, { programDays })
  })
  return stats
}

const link = (alunoId, alunoName) => ({ alunoId, alunoName, alunoPhotoURL: null, status: 'active' })
const nutrition = { days: { '2026-10-12': { kcal: 2300, proteinG: 140, goalKcal: 2400, inTarget: true }, '2026-10-13': { kcal: 3100, proteinG: 150, goalKcal: 2400, inTarget: false } } }

describe('sumiu: 5 dias ou mais sem treinar', () => {
  test('conta desde o último treino; quem nunca treinou, desde que entrou', () => {
    expect(MISSING_AFTER_DAYS).toBe(5)
    expect(idleDays(training(['2026-10-11']), '2026-09-01', TODAY)).toBe(4)
    expect(idleDays(training(['2026-10-10']), '2026-09-01', TODAY)).toBe(5)
    expect(idleDays(null, '2026-10-12', TODAY)).toBe(3)
    expect(idleDays(null, null, TODAY)).toBeNull()
  })

  test('card: 4 dias não acusa, 5 acusa; nunca treinou e entrou há 6 dias acusa; resumo ilegível não acusa', () => {
    const recent = studentSummary({ link: link('a', 'Ana'), sinceDate: '2026-09-01', training: training(['2026-10-11']), nutrition, today: TODAY })
    expect(recent).toMatchObject({ missing: false, idle: 4, last: { date: '2026-10-11', dayName: 'Treino B', ago: 4 } })
    const gone = studentSummary({ link: link('c', 'Carla'), sinceDate: '2026-09-01', training: training(['2026-10-03', '2026-10-10']), nutrition: null, today: TODAY })
    expect(gone).toMatchObject({ missing: true, idle: 5 })
    const never = studentSummary({ link: link('d', 'Davi'), sinceDate: '2026-10-09', training: null, nutrition: null, today: TODAY })
    expect(never).toMatchObject({ missing: true, idle: 6, last: null })
    const fresh = studentSummary({ link: link('e', 'Eva'), sinceDate: '2026-10-13', training: null, nutrition: null, today: TODAY })
    expect(fresh.missing).toBe(false)
    const unknown = studentSummary({ link: link('f', 'Fábio'), sinceDate: '2026-09-01', training: undefined, nutrition: undefined, today: TODAY })
    expect(unknown).toMatchObject({ known: false, missing: false, idle: null, diet: null })
  })
})

describe('semana de cada aluno', () => {
  test('treinos na semana sobre os dias do programa, faixa de seg a dom e aderência da dieta', () => {
    const card = studentSummary({ link: link('a', 'Ana'), sinceDate: '2026-09-01', training: training(['2026-10-08', '2026-10-12', '2026-10-14']), nutrition, today: TODAY })
    expect(card.week.sessions).toBe(2)
    expect(card.week.planned).toBe(4)
    expect(card.week.days.map((day) => day.trained)).toEqual([true, false, true, false, false, false, false])
    expect(card.week.days[3]).toMatchObject({ today: true })
    expect(card.diet).toMatchObject({ inTarget: 1, judged: 3, pct: 33, hasGoal: true })
  })

  test('semana nova zera os treinos; programa sem dias conhecidos fica só com o número', () => {
    const card = studentSummary({ link: link('a', 'Ana'), sinceDate: null, training: training(['2026-10-08'], { programDays: null }), nutrition: null, today: TODAY })
    expect(card.week).toMatchObject({ sessions: 0, planned: null })
  })

  test('"há N dias"', () => {
    expect(daysAgoLabel(0)).toBe('hoje')
    expect(daysAgoLabel(1)).toBe('ontem')
    expect(daysAgoLabel(2)).toBe('há 2 dias')
    expect(daysAgoLabel(null)).toBeNull()
  })
})

describe('ordem do painel', () => {
  test('sumidos primeiro, depois por nome (com acento e sem diferenciar maiúscula)', () => {
    const list = [
      { name: 'beto', missing: false },
      { name: 'Ana', missing: false },
      { name: 'Zeca', missing: true },
      { name: 'Álvaro', missing: false },
      { name: 'Carla', missing: true },
    ]
    expect(sortStudents(list).map((item) => item.name)).toEqual(['Carla', 'Zeca', 'Álvaro', 'Ana', 'beto'])
  })
})
