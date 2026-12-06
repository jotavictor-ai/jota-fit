import { describe, expect, test } from 'vitest'
import {
  CALENDAR_MONTHS,
  HISTORY_MAX,
  applyEditToTrainingStats,
  applyToExerciseStats,
  applyToTrainingStats,
  bestBefore,
  bestResult,
  calendarAdd,
  emptyTrainingStats,
  historyEntry,
  lastProgress,
  previousForDay,
  removeFromExerciseStats,
  removeFromTrainingStats,
  streakWeeks,
  trainingDayStreak,
  weekOverview,
} from './stats.js'
import { addDays, weekDays } from './dates.js'

const work = (weightKg, reps) => ({ type: 'work', weightKg, reps, done: true })
const warmup = (weightKg, reps) => ({ type: 'warmup', weightKg, reps, done: true })

const apply = (prev, sessionId, date, sets) =>
  applyToExerciseStats(prev, { sessionId, date, name: 'Supino reto com barra', sets, tracking: 'weight_reps' })

describe('exerciseStats', () => {
  test('primeira sessão: última vez, melhores marcas e histórico; aquecimento fica só como registro', () => {
    const stats = apply(null, 's1', '2026-10-01', [warmup(20, 12), work(40, 10), work(40, 8), { ...work(45, 5), done: false }])
    expect(stats.count).toBe(1)
    expect(stats.last).toEqual({
      sessionId: 's1',
      date: '2026-10-01',
      sets: [
        { type: 'warmup', weightKg: 20, reps: 12 },
        { type: 'work', weightKg: 40, reps: 10 },
        { type: 'work', weightKg: 40, reps: 8 },
      ],
    })
    expect(stats.best).toMatchObject({ weightKg: 40, reps: 10, volumeKg: 720, e1rm: 53.33 })
    expect(stats.best.dates.weightKg).toBe('2026-10-01')
    expect(stats.history).toHaveLength(1)
    expect(stats.history[0]).toMatchObject({ sessionId: 's1', topWeightKg: 40, topReps: 10, volumeKg: 720, e1rm: 53.33 })
  })

  test('sem série feita, nada muda', () => {
    const prev = apply(null, 's1', '2026-10-01', [work(40, 10)])
    expect(apply(prev, 's2', '2026-10-08', [{ ...work(50, 5), done: false }])).toBe(prev)
    expect(apply(null, 's2', '2026-10-08', [])).toBeNull()
  })

  test('melhor marca acumula; reps andam com a carga do recorde', () => {
    let stats = apply(null, 's1', '2026-10-01', [work(40, 10)])
    stats = apply(stats, 's2', '2026-10-08', [work(42.5, 6)])
    expect(stats.best).toMatchObject({ weightKg: 42.5, reps: 6, volumeKg: 400, e1rm: 53.33 })
    expect(stats.best.dates).toMatchObject({ weightKg: '2026-10-08', volumeKg: '2026-10-01' })
    stats = apply(stats, 's3', '2026-10-15', [work(42.5, 8)])
    expect(stats.best).toMatchObject({ weightKg: 42.5, reps: 8, e1rm: 53.83 })
    expect(stats.last.sessionId).toBe('s3')
    expect(stats.count).toBe(3)
  })

  test('retroativa mais antiga entra no lugar certo e não vira a "última vez"', () => {
    let stats = apply(null, 's1', '2026-10-08', [work(40, 10)])
    stats = apply(stats, 's0', '2026-10-01', [work(35, 10)])
    expect(stats.history.map((entry) => entry.sessionId)).toEqual(['s0', 's1'])
    expect(stats.last.sessionId).toBe('s1')
  })

  test(`histórico capado em ${HISTORY_MAX}, mais recentes; a melhor marca antiga continua`, () => {
    let stats = apply(null, 'big', '2026-01-01', [work(100, 5)])
    for (let i = 1; i <= HISTORY_MAX + 5; i += 1) stats = apply(stats, `s${i}`, addDays('2026-01-01', i), [work(60, 5)])
    expect(stats.history).toHaveLength(HISTORY_MAX)
    expect(stats.history[0].sessionId).toBe('s6')
    expect(stats.history.at(-1).sessionId).toBe(`s${HISTORY_MAX + 5}`)
    expect(stats.count).toBe(HISTORY_MAX + 6)
    expect(stats.best.weightKg).toBe(100)
  })

  test('aplicar a mesma sessão de novo substitui, não duplica', () => {
    let stats = apply(null, 's1', '2026-10-01', [work(40, 10)])
    stats = apply(stats, 's1', '2026-10-01', [work(40, 12)])
    expect(stats.count).toBe(1)
    expect(stats.history).toHaveLength(1)
    expect(stats.best.reps).toBe(12)
  })

  test('peso corporal, tempo e distância guardam a grandeza certa', () => {
    const pullups = applyToExerciseStats(null, { sessionId: 's1', date: '2026-10-01', name: 'Barra fixa', sets: [{ type: 'work', reps: 12, done: true }], tracking: 'reps' })
    expect(pullups.best).toMatchObject({ weightKg: 0, reps: 12 })
    const plank = applyToExerciseStats(null, { sessionId: 's1', date: '2026-10-01', name: 'Prancha', sets: [{ type: 'work', durationSec: 60, done: true }], tracking: 'duration' })
    expect(plank.best.durationSec).toBe(60)
    expect(plank.history[0].topDurationSec).toBe(60)
  })
})

describe('excluir sessão: recálculo do exerciseStats', () => {
  test('histórico completo: recálculo exato a partir das sessões que sobraram', () => {
    let stats = apply(null, 's1', '2026-10-01', [work(40, 10)])
    stats = apply(stats, 's2', '2026-10-08', [work(45, 5)])
    stats = apply(stats, 's3', '2026-10-15', [work(42.5, 8)])
    const after = removeFromExerciseStats(stats, 's2')
    expect(after.count).toBe(2)
    expect(after.history.map((entry) => entry.sessionId)).toEqual(['s1', 's3'])
    expect(after.best).toMatchObject({ weightKg: 42.5, reps: 8, e1rm: 53.83 })
    expect(after.best.dates.weightKg).toBe('2026-10-15')
    const lastRemoved = removeFromExerciseStats(stats, 's3')
    expect(lastRemoved.last.sessionId).toBe('s2')
  })

  test('sessão que nunca entrou no resumo (concluída sem rede, pendente) não mexe nele', () => {
    const stats = apply(null, 's0', '2026-10-08', [work(40, 10)])
    expect(removeFromExerciseStats(stats, 's1', '2026-10-15')).toBe(stats)
    expect(removeFromExerciseStats(stats, 's1')).toBe(stats)
  })

  test('sessão cortada da janela (mais antiga que as 60): só desconta, a marca fica', () => {
    let stats = apply(null, 'big', '2026-01-01', [work(100, 5)])
    for (let i = 1; i <= HISTORY_MAX; i += 1) stats = apply(stats, `s${i}`, addDays('2026-01-01', i), [work(60, 5)])
    const after = removeFromExerciseStats(stats, 'big', '2026-01-01')
    expect(after.count).toBe(HISTORY_MAX)
    expect(after.history).toHaveLength(HISTORY_MAX)
    expect(after.best.weightKg).toBe(100)
  })

  test('última sessão do exercício: o documento sai (null)', () => {
    expect(removeFromExerciseStats(apply(null, 's1', '2026-10-01', [work(40, 10)]), 's1')).toBeNull()
  })

  test('histórico cortado: marca que não veio da sessão excluída fica; a que veio é refeita pela janela', () => {
    let stats = apply(null, 'big', '2026-01-01', [work(100, 5)])
    for (let i = 1; i <= HISTORY_MAX; i += 1) stats = apply(stats, `s${i}`, addDays('2026-01-01', i), [work(60, 5)])
    stats = apply(stats, 'top', addDays('2026-01-01', 200), [work(80, 12)])
    // 'big' saiu da janela, mas a carga de 100 kg continua no best.
    expect(stats.history.some((entry) => entry.sessionId === 'big')).toBe(false)
    const withoutTop = removeFromExerciseStats(stats, 'top')
    expect(withoutTop.best.weightKg).toBe(100)
    // O volume de 960 kg veio da 'top': volta para o melhor da janela (300 kg).
    expect(withoutTop.best.volumeKg).toBe(300)
    expect(withoutTop.count).toBe(HISTORY_MAX + 1)
  })

  test('marca de antes de uma sessão (selos ao editar)', () => {
    let stats = apply(null, 's1', '2026-10-01', [work(40, 10)])
    stats = apply(stats, 's2', '2026-10-08', [work(45, 5)])
    expect(bestBefore(stats, 's2', '2026-10-08')).toMatchObject({ weightKg: 40, reps: 10 })
    expect(bestBefore(stats, 's1', '2026-10-01')).toBeNull()
  })

  test('selo de evolução: última vez contra a anterior', () => {
    let stats = apply(null, 's1', '2026-10-01', [work(40, 10)])
    expect(lastProgress(stats, 'weight_reps')).toBeNull()
    stats = apply(stats, 's2', '2026-10-08', [work(45, 5)])
    expect(lastProgress(stats, 'weight_reps')).toEqual({ key: 'topWeightKg', value: 45, before: 40, delta: 5, pct: 12.5 })
  })

  test('linha do histórico só com as séries feitas', () => {
    const entry = historyEntry({ sessionId: 's1', date: '2026-10-01', sets: [work(40, 10), { ...work(40, 8), done: false, pr: ['weight'] }], tracking: 'weight_reps' })
    expect(entry.sets).toEqual([{ type: 'work', weightKg: 40, reps: 10 }])
  })
})

// ---------- stats/training ----------

let counter = 0
function session(date, extra = {}) {
  counter += 1
  return {
    id: `s${counter}`,
    dayId: 'dA',
    dayName: 'Treino A',
    programId: 'p1',
    date,
    durationSec: 3000,
    totals: { volumeKg: 5000, sets: 15, reps: 120, durationSec: 0 },
    prs: [],
    ...extra,
  }
}

const TODAY = '2026-10-15' // quinta, semana 2026-W42

describe('stats/training', () => {
  test('primeira sessão: semana ISO, calendário, total, última sessão e recentes', () => {
    const s = session(TODAY, { prs: [{ kind: 'weight' }] })
    const stats = applyToTrainingStats(null, s, TODAY)
    expect(stats).toMatchObject({
      weekKey: '2026-W42',
      weekSessions: 1,
      weekVolumeKg: 5000,
      weekSets: 15,
      calendar: { '2026-10': ['15'] },
      totalSessions: 1,
      streakWeeks: 1,
      lastSession: { id: s.id, dayId: 'dA', dayName: 'Treino A', date: TODAY, programId: 'p1' },
    })
    expect(stats.recent[0]).toMatchObject({ id: s.id, volumeKg: 5000, durationSec: 3000, prs: 1 })
    expect(stats.lastByDay.dA).toMatchObject({ id: s.id, volumeKg: 5000, durationSec: 3000, sets: 15 })
  })

  test('semana nova zera os contadores; sessão de outra semana não soma', () => {
    let stats = applyToTrainingStats(null, session('2026-10-09'), '2026-10-09')
    expect(stats.weekKey).toBe('2026-W41')
    stats = applyToTrainingStats(stats, session('2026-10-13'), TODAY)
    expect(stats).toMatchObject({ weekKey: '2026-W42', weekSessions: 1, weekVolumeKg: 5000, totalSessions: 2 })
    stats = applyToTrainingStats(stats, session('2026-10-08'), TODAY)
    expect(stats).toMatchObject({ weekSessions: 1, totalSessions: 3 })
  })

  test('sequência de semanas: conta seguidas; a semana atual sem treino ainda não quebra', () => {
    const calendar = calendarAdd(calendarAdd(calendarAdd({}, '2026-09-30'), '2026-10-06'), '2026-10-08')
    expect(streakWeeks(calendar, TODAY)).toBe(2) // W40 e W41; W42 ainda sem treino
    expect(streakWeeks(calendarAdd(calendar, '2026-10-14'), TODAY)).toBe(3)
    expect(streakWeeks(calendar, '2026-10-22')).toBe(0) // W42 passou em branco
    expect(streakWeeks({}, TODAY)).toBe(0)
  })

  test(`calendário capado em ${CALENDAR_MONTHS} meses (os mais recentes), dias sem repetir`, () => {
    // 14 meses seguidos, de jan/2026 a fev/2027 (o último dia repetido não duplica).
    const firsts = Array.from({ length: 14 }, (_, i) => `${2026 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`)
    let calendar = {}
    for (const date of [...firsts, '2027-02-01']) calendar = calendarAdd(calendar, date)
    expect(Object.keys(calendar)).toHaveLength(CALENDAR_MONTHS)
    expect(Object.keys(calendar)[0]).toBe('2026-03')
    expect(calendar['2027-02']).toEqual(['01'])
  })

  test('retroativa antiga não vira a última sessão (rotação segue a mais recente)', () => {
    const today = session(TODAY, { dayId: 'dA' })
    let stats = applyToTrainingStats(null, today, TODAY)
    stats = applyToTrainingStats(stats, session('2026-10-14', { dayId: 'dC', dayName: 'Treino C' }), TODAY)
    expect(stats.lastSession.id).toBe(today.id)
    expect(stats.recent.map((item) => item.date)).toEqual([TODAY, '2026-10-14'])
    expect(Object.keys(stats.lastByDay).sort()).toEqual(['dA', 'dC'])
  })

  test('recentes: no máximo 5, mais nova primeiro', () => {
    let stats = null
    for (let i = 0; i < 7; i += 1) stats = applyToTrainingStats(stats, session(addDays('2026-10-01', i)), TODAY)
    expect(stats.recent).toHaveLength(5)
    expect(stats.recent[0].date).toBe('2026-10-07')
  })

  test('editar sessão concluída ajusta a semana e os recentes pela diferença', () => {
    const before = session(TODAY)
    const stats = applyToTrainingStats(null, before, TODAY)
    const after = { ...before, totals: { volumeKg: 5500, sets: 16, reps: 128, durationSec: 0 }, prs: [{ kind: 'weight' }] }
    const edited = applyEditToTrainingStats(stats, before, after, TODAY)
    expect(edited).toMatchObject({ weekSessions: 1, weekVolumeKg: 5500, weekSets: 16, totalSessions: 1 })
    expect(edited.recent[0]).toMatchObject({ volumeKg: 5500, prs: 1 })
    expect(edited.lastByDay.dA.volumeKg).toBe(5500)
  })

  test('excluir sessão recalcula a partir das sessões que sobraram', () => {
    const a = session('2026-10-13', { dayId: 'dA' })
    const b = session('2026-10-14', { dayId: 'dB', dayName: 'Treino B' })
    const c = session(TODAY, { dayId: 'dA' })
    let stats = null
    for (const item of [a, b, c]) stats = applyToTrainingStats(stats, item, TODAY)
    const after = removeFromTrainingStats(stats, c, { remaining: [b, a], sameDayLeft: false, today: TODAY })
    expect(after).toMatchObject({ totalSessions: 2, weekSessions: 2, weekVolumeKg: 10000, weekSets: 30, calendar: { '2026-10': ['13', '14'] } })
    expect(after.lastSession.id).toBe(b.id)
    expect(after.lastByDay.dA.id).toBe(a.id)
    expect(after.recent.map((item) => item.id)).toEqual([b.id, a.id])
    const again = removeFromTrainingStats(after, a, { remaining: [b], sameDayLeft: false, today: TODAY })
    expect(again.lastByDay.dA).toBeUndefined()
    const sameDay = removeFromTrainingStats(stats, c, { remaining: [b, a], sameDayLeft: true, today: TODAY })
    expect(sameDay.calendar['2026-10']).toContain('15')
  })

  test('visão da semana: segunda a domingo, treinados em ouro, contadores da semana atual', () => {
    const stats = applyToTrainingStats(applyToTrainingStats(null, session('2026-10-13'), TODAY), session(TODAY), TODAY)
    const view = weekOverview(stats, weekDays(TODAY), TODAY)
    expect(view.days.map((day) => day.trained)).toEqual([false, true, false, true, false, false, false])
    expect(view.days[3]).toMatchObject({ today: true, future: false })
    expect(view.days[4].future).toBe(true)
    expect(view).toMatchObject({ sessions: 2, volumeKg: 10000, sets: 30, streak: 1 })
    expect(weekOverview(stats, weekDays('2026-10-20'), '2026-10-20')).toMatchObject({ sessions: 0, volumeKg: 0, streak: 1 })
    expect(weekOverview(emptyTrainingStats(TODAY), weekDays(TODAY), TODAY).streak).toBe(0)
  })
})

describe('previousForDay (comparação do resumo)', () => {
  const stats = { lastByDay: { d1: { id: 's1', date: '2026-10-08', volumeKg: 400, durationSec: 3000, sets: 4, reps: 40 } } }

  test('a última sessão do mesmo dia, se for de antes desta', () => {
    expect(previousForDay(stats, { id: 's2', dayId: 'd1', date: '2026-10-15' })).toEqual(stats.lastByDay.d1)
    expect(previousForDay(stats, { id: 's2', dayId: 'd1', date: '2026-10-15' })).not.toBe(stats.lastByDay.d1)
  })

  test('ela mesma, uma mais nova, outro dia ou sem resumo: nada para comparar', () => {
    expect(previousForDay(stats, { id: 's1', dayId: 'd1', date: '2026-10-15' })).toBeNull()
    expect(previousForDay(stats, { id: 's0', dayId: 'd1', date: '2026-10-01' })).toBeNull()
    expect(previousForDay(stats, { id: 's3', dayId: 'd2', date: '2026-10-15' })).toBeNull()
    expect(previousForDay(null, { id: 's3', dayId: 'd1', date: '2026-10-15' })).toBeNull()
  })
})

describe('programs (ciclos do programa e dias do painel)', () => {
  const day = (date, dayId, extra = {}) => session(date, { dayId, dayName: `Treino ${dayId.slice(1)}`, ...extra })

  test('conta as sessões por dia de cada programa, com começo, fim e quantos dias o programa tem', () => {
    let stats = applyToTrainingStats(null, day('2026-09-21', 'dA'), TODAY, { programDays: 3 })
    stats = applyToTrainingStats(stats, day('2026-09-23', 'dB'), TODAY)
    stats = applyToTrainingStats(stats, day('2026-09-25', 'dA'), TODAY, { programDays: 3 })
    expect(stats.programs.p1).toMatchObject({ days: 3, counts: { dA: 2, dB: 1 }, since: '2026-09-21', last: '2026-09-25', lastCompleted: { dayId: 'dA' } })
    // Retroativa mais antiga: começo volta; outro programa entra separado e sem dias conhecidos.
    stats = applyToTrainingStats(stats, day('2026-09-20', 'dC'), TODAY)
    stats = applyToTrainingStats(stats, day('2026-10-01', 'x1', { programId: 'p2' }), TODAY)
    expect(stats.programs.p1).toMatchObject({ counts: { dA: 2, dB: 1, dC: 1 }, since: '2026-09-20' })
    expect(stats.programs.p2).toMatchObject({ days: null, counts: { x1: 1 }, since: '2026-10-01', last: '2026-10-01', lastCompleted: { dayId: 'x1' } })
  })

  test('alternativos contam no histórico sem ocupar vagas do ciclo do plano principal', () => {
    let stats = applyToTrainingStats(null, day('2026-09-21', 'dB'), TODAY, { programDays: 3 })
    delete stats.programs.p1.lastCompleted // documento pré-alternativos
    for (let i = 0; i < 7; i += 1) stats = applyToTrainingStats(stats, day(addDays('2026-10-01', i), `altDay${i}`, { programId: `alt_${i}` }), TODAY)
    expect(Object.keys(stats.programs)).toEqual(['p1'])
    expect(stats.programs.p1).toMatchObject({ counts: { dB: 1 }, lastCompleted: { dayId: 'dB' } })
    expect(stats.totalSessions).toBe(8)
    expect(stats.lastSession.programId).toBe('alt_6')
    expect(stats.recent).toHaveLength(5)
  })

  test('no máximo 5 programas: ficam os usados por último', () => {
    let stats = null
    for (let i = 0; i < 7; i += 1) stats = applyToTrainingStats(stats, day(addDays('2026-09-01', i), 'd1', { programId: `p${i}` }), TODAY)
    expect(Object.keys(stats.programs).sort()).toEqual(['p2', 'p3', 'p4', 'p5', 'p6'])
  })

  test('excluir desconta o dia; programa sem sessão sai; começo e fim refeitos pelas que sobraram', () => {
    const a = day('2026-09-21', 'dA')
    const b = day('2026-09-23', 'dB')
    const c = day('2026-09-25', 'dA')
    let stats = null
    for (const item of [a, b, c]) stats = applyToTrainingStats(stats, item, TODAY, { programDays: 2 })
    let after = removeFromTrainingStats(stats, a, { remaining: [c, b], sameDayLeft: false, today: TODAY })
    expect(after.programs.p1).toMatchObject({ days: 2, counts: { dA: 1, dB: 1 }, since: '2026-09-23', last: '2026-09-25', lastCompleted: { id: c.id } })
    after = removeFromTrainingStats(after, c, { remaining: [b], sameDayLeft: false, today: TODAY })
    expect(after.programs.p1).toMatchObject({ days: 2, counts: { dB: 1 }, since: '2026-09-23', last: '2026-09-23', lastCompleted: { id: b.id } })
    after = removeFromTrainingStats(after, b, { remaining: [], sameDayLeft: false, today: TODAY })
    expect(after.programs).toEqual({})
  })

  test('resumo vazio já tem programs: regravar por cima (update da migração) nunca deixa ciclos velhos', () => {
    expect(emptyTrainingStats(TODAY).programs).toEqual({})
    const only = applyToTrainingStats(null, day('2026-10-01', 'dA'), TODAY)
    expect(removeFromTrainingStats(only, { ...only.lastSession, ...day('2026-10-01', 'dA'), id: only.lastSession.id }, { remaining: [], sameDayLeft: false, today: TODAY }).programs).toEqual({})
  })

  test('resumo de antes da fase 5 (sem programs) passa a contar daqui em diante', () => {
    const legacy = applyToTrainingStats(null, day('2026-10-01', 'dA'), TODAY)
    delete legacy.programs
    const next = applyToTrainingStats(legacy, day('2026-10-08', 'dB'), TODAY, { programDays: 2 })
    expect(next.programs.p1).toMatchObject({ days: 2, counts: { dB: 1 }, since: '2026-10-08', last: '2026-10-08', lastCompleted: { dayId: 'dB' } })
    expect(next.totalSessions).toBe(2)
  })
})

describe('melhor resultado (histórico do exercício)', () => {
  test('carga: a melhor, com as reps, a data e quanto subiu desde a primeira sessão guardada', () => {
    let stats = apply(null, 's1', '2026-07-08', [work(87.5, 8)])
    stats = apply(stats, 's2', '2026-08-01', [work(95, 6)])
    stats = apply(stats, 's3', '2026-10-12', [work(100, 5)])
    stats = apply(stats, 's4', '2026-10-14', [work(97.5, 6)])
    expect(bestResult(stats, 'weight_reps')).toEqual({ kind: 'weightKg', value: 100, reps: 5, date: '2026-10-12', from: { value: 87.5, date: '2026-07-08', delta: 12.5 } })
  })

  test('peso corporal (reps), tempo; só uma sessão ou a marca da primeira: sem "desde"', () => {
    const reps = (r) => ({ type: 'work', reps: r, done: true })
    let pull = applyToExerciseStats(null, { sessionId: 's1', date: '2026-09-01', name: 'Barra fixa', sets: [reps(6)], tracking: 'reps' })
    expect(bestResult(pull, 'reps')).toEqual({ kind: 'reps', value: 6, date: '2026-09-01', from: null })
    pull = applyToExerciseStats(pull, { sessionId: 's2', date: '2026-10-01', name: 'Barra fixa', sets: [reps(10)], tracking: 'reps' })
    expect(bestResult(pull, 'reps').from).toEqual({ value: 6, date: '2026-09-01', delta: 4 })
    const plank = applyToExerciseStats(null, { sessionId: 's1', date: '2026-09-01', name: 'Prancha', sets: [{ type: 'work', durationSec: 90, done: true }], tracking: 'duration' })
    const later = applyToExerciseStats(plank, { sessionId: 's2', date: '2026-09-08', name: 'Prancha', sets: [{ type: 'work', durationSec: 60, done: true }], tracking: 'duration' })
    expect(bestResult(later, 'duration')).toEqual({ kind: 'durationSec', value: 90, date: '2026-09-01', from: null })
    expect(bestResult(null, 'weight_reps')).toBeNull()
  })
})

describe('dias consecutivos de treino exibidos', () => {
  test('inclui hoje, conta duas sessões na mesma data uma vez e atravessa o ano', () => {
    const calendar = { '2026-12': ['30', '31'], '2027-01': ['01', '01', '03'] }
    expect(trainingDayStreak(calendar, '2027-01-01')).toEqual({ days: 3, through: '2027-01-01' })
  })

  test('mantém a sequência de ontem enquanto hoje está em aberto e para na primeira lacuna', () => {
    const calendar = { '2026-12': ['01', '03', '04', '07'] }
    expect(trainingDayStreak(calendar, '2026-12-05')).toEqual({ days: 2, through: '2026-12-04' })
    expect(trainingDayStreak(calendar, '2026-12-06')).toEqual({ days: 0, through: null })
  })

  test('calendário ausente ou só com datas futuras não exibe sequência', () => {
    for (const calendar of [undefined, {}, { '2026-12': ['11'] }]) {
      expect(trainingDayStreak(calendar, '2026-12-10')).toEqual({ days: 0, through: null })
    }
  })
})
