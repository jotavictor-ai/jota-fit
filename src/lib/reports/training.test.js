import { describe, expect, test } from 'vitest'
import { addDays, localDateKey } from '../training/dates.js'
import { sessionTotals } from '../training/metrics.js'
import {
  MONTHS_MAX,
  RECORDS_MAX,
  WEEKS_MAX,
  applyToReports,
  bucketOf,
  buildReports,
  calendarMonths,
  calendarWeeks,
  contribution,
  coverage,
  editReports,
  emptyReports,
  forgottenMuscles,
  heatLevels,
  muscleRanking,
  muscleSets,
  periodLabel,
  periodOf,
  periodPhrase,
  previousPeriod,
  programMuscles,
  recordsOf,
  removeFromReports,
  shortDayName,
  weeklySeries,
} from './training.js'

const FORTALEZA = 'America/Fortaleza'
const TODAY = '2026-10-15' // quinta, semana 2026-W42

const work = (weightKg, reps, done = true) => ({ type: 'work', weightKg, reps, done })
const warmup = (weightKg, reps) => ({ type: 'warmup', weightKg, reps, done: true })

const BENCH = { exerciseId: 'bench', name: 'Supino reto com barra', primary: ['chest'], secondary: ['triceps', 'front-deltoids'] }
const PULL = { exerciseId: 'pulldown', name: 'Puxada alta', primary: ['upper-back'], secondary: ['biceps'] }
const SQUAT = { exerciseId: 'squat', name: 'Agachamento livre', primary: ['quadriceps', 'gluteal'], secondary: ['hamstring'] }
const PULLUP = { exerciseId: 'pullup', name: 'Barra fixa', primary: ['upper-back'], secondary: ['biceps'], tracking: 'reps' }

function exercise(def, sets) {
  return {
    itemId: def.exerciseId,
    exerciseId: def.exerciseId,
    ex: { name: def.name, primary: def.primary, secondary: def.secondary, tracking: def.tracking ?? 'weight_reps' },
    sets,
  }
}

let counter = 0
function session(date, exercises, extra = {}) {
  counter += 1
  return {
    id: extra.id ?? `s${String(counter).padStart(3, '0')}`,
    programId: 'p1',
    dayId: 'dA',
    dayName: 'Treino A',
    status: 'done',
    date,
    startedAt: Date.parse(`${date}T21:00:00Z`) + counter,
    durationSec: 3000,
    totals: sessionTotals(exercises),
    prs: [],
    exercises,
    ...extra,
  }
}

const chest = (date, extra) => session(date, [exercise(BENCH, [warmup(20, 12), work(40, 10), work(40, 8), work(42.5, 6)])], extra)
const back = (date, extra) => session(date, [exercise(PULL, [work(50, 10), work(50, 9)])], { dayId: 'dB', dayName: 'Treino B', ...extra })

describe('séries por músculo', () => {
  test('principal conta 1 por série feita, secundário conta meia; aquecimento e série não feita ficam de fora', () => {
    const sets = muscleSets([exercise(BENCH, [warmup(20, 12), work(40, 10), work(40, 8), work(45, 5, false)])])
    expect(sets).toEqual({ chest: 2, triceps: 1, 'front-deltoids': 1 })
  })

  test('soma entre exercícios; músculo nas duas listas conta como principal; chave fora do mapa é ignorada', () => {
    const odd = { exerciseId: 'odd', name: 'Estranho', primary: ['chest', 'calf-raise'], secondary: ['chest', 'triceps'] }
    const sets = muscleSets([exercise(BENCH, [work(40, 10)]), exercise(odd, [work(10, 10), work(10, 10)]), exercise(PULLUP, [{ type: 'work', reps: 8, done: true }])])
    expect(sets).toEqual({ chest: 3, triceps: 1.5, 'front-deltoids': 0.5, 'upper-back': 1, biceps: 0.5 })
  })

  test('contribuição da sessão: volume, séries, duração só das cronometradas e recordes', () => {
    const live = chest('2026-10-13', { prs: [{ exerciseId: 'bench', kind: 'weight', value: 42.5, before: 40 }] })
    expect(contribution(live)).toEqual({
      sessions: 1,
      volumeKg: 975,
      sets: 3,
      durationSec: 3000,
      timed: 1,
      prs: 1,
      muscles: { chest: 3, triceps: 1.5, 'front-deltoids': 1.5 },
      direct: { chest: 3 },
    })
    const retro = chest('2026-10-13', { durationSec: null })
    expect(contribution(retro)).toMatchObject({ durationSec: 0, timed: 0 })
  })
})

describe('stats/reports: concluir, editar e excluir', () => {
  test('primeira sessão: semana ISO, mês, tudo, o dia com o nome do treino e os recordes com o nome do exercício', () => {
    const s = chest('2026-10-13', { prs: [{ exerciseId: 'bench', kind: 'weight', value: 42.5, before: 40 }] })
    const reports = applyToReports(null, s)
    expect(Object.keys(reports.weeks)).toEqual(['2026-W42'])
    expect(Object.keys(reports.months)).toEqual(['2026-10'])
    expect(reports.total).toEqual(reports.weeks['2026-W42'])
    expect(reports.total).toMatchObject({ sessions: 1, volumeKg: 975, sets: 3, prs: 1 })
    expect(reports.days).toEqual({ '2026-10-13': [{ id: s.id, name: 'Treino A' }] })
    expect(reports.records).toEqual([{ sessionId: s.id, date: '2026-10-13', exerciseId: 'bench', name: 'Supino reto com barra', kind: 'weight', value: 42.5, before: 40 }])
  })

  test('semana e mês no fuso de Fortaleza: domingo 23h30 e 31/10 às 22h ficam no período local, não no de UTC', () => {
    // A data da sessão é a local do aparelho (localDateKey), como o app grava.
    const sundayNight = localDateKey(Date.UTC(2026, 9, 19, 2, 30), FORTALEZA) // dom 18/10 23:30 (seg 02:30 UTC)
    const halloween = localDateKey(Date.UTC(2026, 10, 1, 1, 0), FORTALEZA) // sáb 31/10 22:00 (01/11 UTC)
    expect([sundayNight, halloween]).toEqual(['2026-10-18', '2026-10-31'])
    const reports = buildReports([chest(sundayNight), back(halloween)])
    expect(Object.keys(reports.weeks).sort()).toEqual(['2026-W42', '2026-W44'])
    expect(Object.keys(reports.months)).toEqual(['2026-10'])
    expect(reports.months['2026-10'].sessions).toBe(2)
  })

  test('aplicar a mesma sessão de novo não duplica', () => {
    const s = chest('2026-10-13')
    const once = applyToReports(null, s)
    expect(applyToReports(once, s)).toEqual(once)
  })

  test('editar soma a diferença: volume, séries, músculos, duração e recordes da sessão', () => {
    const before = chest('2026-10-13')
    const reports = applyToReports(applyToReports(null, back('2026-10-12')), before)
    const after = { ...before, durationSec: 3600, exercises: [exercise(BENCH, [work(45, 8)])], prs: [{ exerciseId: 'bench', kind: 'weight', value: 45, before: 42.5 }] }
    after.totals = sessionTotals(after.exercises)
    const edited = editReports(reports, before, after)
    expect(edited.weeks['2026-W42']).toMatchObject({ sessions: 2, volumeKg: 950 + 360, sets: 3, durationSec: 6600, timed: 2, prs: 1 })
    expect(edited.weeks['2026-W42'].muscles).toEqual({ chest: 1, triceps: 0.5, 'front-deltoids': 0.5, 'upper-back': 2, biceps: 1 })
    expect(edited.records.map((record) => record.value)).toEqual([45])
    expect(edited.total).toEqual(edited.weeks['2026-W42'])
  })

  test('excluir tira dos períodos, do dia e dos recordes; período vazio some', () => {
    const a = back('2026-10-05', { prs: [{ exerciseId: 'pulldown', kind: 'reps', value: 10, before: 9, weightKg: 50 }] })
    const b = chest('2026-10-13')
    const reports = buildReports([a, b])
    const without = removeFromReports(reports, a)
    expect(Object.keys(without.weeks)).toEqual(['2026-W42'])
    expect(without.total).toEqual(without.weeks['2026-W42'])
    expect(without.days).toEqual({ '2026-10-13': [{ id: b.id, name: 'Treino A' }] })
    expect(without.records).toEqual([])
    expect(removeFromReports(null, a)).toBeNull()
  })

  test('sessão que nunca entrou nos relatórios (de antes deles, sem recálculo): editar e excluir não mexem', () => {
    const counted = chest('2026-10-13')
    const reports = applyToReports(null, counted)
    // No mesmo mês e num mês antes do primeiro guardado: as duas nunca entraram.
    for (const legacy of [back('2026-10-01'), back('2026-09-08')]) {
      expect(removeFromReports(reports, legacy)).toEqual(reports)
      expect(editReports(reports, legacy, { ...legacy, durationSec: 10 })).toEqual(reports)
    }
  })

  test('sessão mais antiga que os 12 meses de dias: excluir ainda tira do total', () => {
    const old = back('2025-08-04')
    let reports = applyToReports(null, old)
    for (let month = 0; month < 12; month += 1) reports = applyToReports(reports, chest(`2026-${String(month + 1).padStart(2, '0')}-10`))
    expect(reports.days['2025-08-04']).toBeUndefined()
    expect(reports.total.sessions).toBe(13)
    const without = removeFromReports(reports, old)
    expect(without.total.sessions).toBe(12)
    expect(without.total.muscles['upper-back']).toBeUndefined()
  })

  test(`tetos: ${WEEKS_MAX} semanas, ${MONTHS_MAX} meses, dias de 12 meses e ${RECORDS_MAX} recordes (os mais recentes)`, () => {
    const sessions = []
    for (let i = 0; i < 70; i += 1) {
      sessions.push(chest(addDays('2025-06-02', i * 7), { prs: [{ exerciseId: 'bench', kind: 'volume', value: 1000 + i, before: 999 + i }] }))
    }
    const reports = buildReports(sessions)
    expect(Object.keys(reports.weeks)).toHaveLength(WEEKS_MAX)
    expect(Object.keys(reports.months)).toHaveLength(MONTHS_MAX)
    expect(new Set(Object.keys(reports.days).map((date) => date.slice(0, 7))).size).toBe(12)
    expect(reports.records).toHaveLength(RECORDS_MAX)
    expect(reports.records[0].date).toBe(sessions.at(-1).date)
    expect(reports.total.sessions).toBe(70)
  })

  test('recálculo do zero bate com o incremental (concluir em ordem, retroativa, editar e excluir)', () => {
    const a = chest('2026-09-28', { prs: [{ exerciseId: 'bench', kind: 'weight', value: 40, before: 37.5 }] })
    const b = back('2026-10-01')
    const c = chest('2026-10-06', { durationSec: null })
    const d = back('2026-10-08', { prs: [{ exerciseId: 'pulldown', kind: 'volume', value: 950, before: 900 }] })
    const retro = session('2026-10-05', [exercise(SQUAT, [work(60, 8), work(60, 8)])], { dayId: 'dC', dayName: 'Treino C' })
    let incremental = null
    for (const item of [a, b, c, d, retro]) incremental = applyToReports(incremental, item)
    const editedB = { ...b, exercises: [exercise(PULL, [work(52.5, 10), work(52.5, 10), work(52.5, 8)])], durationSec: 3300 }
    editedB.totals = sessionTotals(editedB.exercises)
    incremental = editReports(incremental, b, editedB)
    incremental = removeFromReports(incremental, c)
    expect(incremental).toEqual(buildReports([a, editedB, d, retro]))
  })

  test('cobertura: quantas sessões os relatórios contam contra o total do resumo do treino', () => {
    const reports = buildReports([chest('2026-10-13')])
    expect(coverage(reports, { totalSessions: 1 })).toEqual({ counted: 1, total: 1, complete: true })
    expect(coverage(reports, { totalSessions: 13 })).toEqual({ counted: 1, total: 13, complete: false })
    expect(coverage(null, { totalSessions: 0 }).complete).toBe(true)
    expect(coverage(emptyReports(), null).complete).toBe(true)
  })
})

describe('leitura por período', () => {
  const reports = buildReports([
    back('2026-09-29', { prs: [{ exerciseId: 'pulldown', kind: 'weight', value: 50, before: 47.5 }] }),
    chest('2026-10-06'),
    chest('2026-10-13', { prs: [{ exerciseId: 'bench', kind: 'weight', value: 42.5, before: 40 }] }),
    back('2026-10-14', { durationSec: 2400 }),
  ])

  test('Semana = semana ISO de hoje, Mês = mês de hoje, Geral = tudo; e o período anterior', () => {
    const week = periodOf('semana', TODAY)
    expect(week).toEqual({ id: 'semana', from: '2026-10-12', to: '2026-10-18', week: '2026-W42' })
    expect(bucketOf(reports, week)).toMatchObject({ sessions: 2, timed: 2, durationSec: 5400 })
    expect(bucketOf(reports, previousPeriod(week))).toMatchObject({ sessions: 1 })
    const month = periodOf('mes', TODAY)
    expect(month).toEqual({ id: 'mes', from: '2026-10-01', to: '2026-10-31', month: '2026-10' })
    expect(bucketOf(reports, month).sessions).toBe(3)
    expect(bucketOf(reports, previousPeriod(month)).sessions).toBe(1)
    expect(bucketOf(reports, periodOf('geral', TODAY)).sessions).toBe(4)
    expect(previousPeriod(periodOf('geral', TODAY))).toBeNull()
    expect(bucketOf(reports, periodOf('semana', '2026-11-02'))).toMatchObject({ sessions: 0, muscles: {} })
  })

  test('rótulo e frase do período', () => {
    expect(periodLabel(periodOf('semana', TODAY))).toBe('12 a 18 de out')
    expect(periodLabel(periodOf('semana', '2026-10-01'))).toBe('28 de set a 4 de out')
    expect(periodLabel(periodOf('mes', TODAY))).toBe('Outubro de 2026')
    expect(periodLabel(periodOf('geral', TODAY), '2026-07-08')).toBe('Desde 8 de jul')
    expect(periodLabel(periodOf('geral', TODAY))).toBe('Tudo o que foi registrado')
    expect(['semana', 'mes', 'geral'].map((id) => periodPhrase(periodOf(id, TODAY)))).toEqual(['nesta semana', 'neste mês', 'até agora'])
  })

  test('recordes do período', () => {
    expect(recordsOf(reports, periodOf('semana', TODAY)).map((record) => record.exerciseId)).toEqual(['bench'])
    expect(recordsOf(reports, periodOf('mes', TODAY))).toHaveLength(1)
    expect(recordsOf(reports, periodOf('geral', TODAY))).toHaveLength(2)
  })

  test('volume por semana: desde a primeira semana guardada (até 12; Geral até 53), vazias em zero, destaque no período', () => {
    const series = weeklySeries(reports, periodOf('semana', TODAY), TODAY)
    expect(series.map((bar) => bar.key)).toEqual(['2026-W40', '2026-W41', '2026-W42'])
    expect(series.at(-1)).toMatchObject({ current: true, highlight: true, sessions: 2 })
    expect(series[0]).toMatchObject({ highlight: false, sessions: 1 })
    const month = weeklySeries(reports, periodOf('mes', TODAY), TODAY)
    expect(month.filter((bar) => bar.highlight).map((bar) => bar.key)).toEqual(['2026-W40', '2026-W41', '2026-W42'])
    expect(weeklySeries(reports, periodOf('geral', TODAY), TODAY, 'sets').map((bar) => bar.value)).toEqual([2, 3, 5])
    // Começou há meses: Semana e Mês mostram as últimas 12 (as sem treino com zero); Geral, todas.
    const long = buildReports([back('2026-03-02'), chest('2026-08-03'), chest('2026-10-13')])
    const twelve = weeklySeries(long, periodOf('semana', TODAY), TODAY)
    expect(twelve).toHaveLength(12)
    expect(twelve.filter((bar) => bar.value > 0).map((bar) => bar.key)).toEqual(['2026-W32', '2026-W42'])
    expect(weeklySeries(long, periodOf('geral', TODAY), TODAY)).toHaveLength(33)
    expect(weeklySeries(emptyReports(), periodOf('semana', TODAY), TODAY)).toHaveLength(1)
  })

  test('ranking dos músculos com a fatia de cada um; intensidade do mapa em 4 níveis pelo mais trabalhado', () => {
    const bucket = bucketOf(reports, periodOf('geral', TODAY))
    const ranking = muscleRanking(bucket)
    // Empate (3 séries cada): na ordem do mapa muscular.
    expect(ranking.map((item) => item.muscle)).toEqual(['chest', 'upper-back', 'front-deltoids', 'triceps', 'biceps'])
    expect(ranking[0]).toMatchObject({ sets: 6 })
    expect(ranking.reduce((sum, item) => sum + item.share, 0)).toBeCloseTo(1)
    // peito 6, costas 4, tríceps 3, ombro 3, bíceps 2: proporção do maior (6) em faixas de 25%.
    expect(heatLevels(bucket)).toEqual({ chest: 4, 'upper-back': 3, triceps: 3, 'front-deltoids': 3, biceps: 2 })
    expect(heatLevels({ muscles: { chest: 10, biceps: 2 } })).toEqual({ chest: 4, biceps: 1 })
    expect(muscleRanking(null)).toEqual([])
  })

  test('músculo esquecido: alvo do programa sem nenhuma série direta no período (período vazio não acusa)', () => {
    const program = { days: [{ items: [{ ex: { primary: ['chest'] } }, { ex: { primary: ['calves'], secondary: ['hamstring'] } }] }, { items: [{ ex: { primary: ['upper-back', 'cardio'] } }] }] }
    expect(programMuscles(program)).toEqual(['chest', 'upper-back', 'calves'])
    expect(forgottenMuscles(bucketOf(reports, periodOf('semana', TODAY)), program)).toEqual(['calves'])
    expect(forgottenMuscles(bucketOf(reports, periodOf('semana', '2026-11-02')), program)).toEqual([])
    expect(forgottenMuscles(bucketOf(reports, periodOf('geral', TODAY)), null)).toEqual([])
    // Panturrilha como secundária do agachamento (meia série) não tira o alerta: série direta é que conta.
    const legs = buildReports([session(TODAY, [exercise(SQUAT, [work(60, 8)])], { dayId: 'dC' })])
    const legDay = { days: [{ items: [{ ex: { primary: ['quadriceps'] } }, { ex: { primary: ['hamstring'] } }] }] }
    expect(bucketOf(legs, periodOf('semana', TODAY)).muscles.hamstring).toBe(0.5)
    expect(forgottenMuscles(bucketOf(legs, periodOf('semana', TODAY)), legDay)).toEqual(['hamstring'])
  })

  test('calendário do mês de segunda a domingo, com os treinos de cada dia; meses navegáveis', () => {
    const weeks = calendarWeeks(reports, '2026-10', TODAY)
    expect(weeks).toHaveLength(5)
    expect(weeks[0][0]).toMatchObject({ date: '2026-09-28', inMonth: false })
    expect(weeks[0][1].sessions).toEqual([expect.objectContaining({ name: 'Treino B' })])
    const thirteenth = weeks.flat().find((cell) => cell.date === '2026-10-13')
    expect(thirteenth).toMatchObject({ day: 13, inMonth: true, today: false, future: false })
    expect(weeks.flat().find((cell) => cell.date === TODAY)).toMatchObject({ today: true })
    expect(weeks.flat().find((cell) => cell.date === '2026-10-16').future).toBe(true)
    expect(calendarWeeks(reports, '2026-03', TODAY)).toHaveLength(6) // 1º/mar/2026 é domingo
    expect(calendarMonths(reports, TODAY)).toEqual(['2026-09', '2026-10'])
    expect(calendarMonths(emptyReports(), TODAY)).toEqual(['2026-10'])
    const old = buildReports([chest('2025-01-06'), chest('2026-10-13')])
    expect(calendarMonths(old, TODAY)).toHaveLength(12)
    // Quem vê ainda está em 31/10 e o aluno (outro fuso) já treinou em 1º/11: o calendário vai até novembro.
    expect(calendarMonths(buildReports([chest('2026-11-01')]), '2026-10-31')).toEqual(['2026-10', '2026-11'])
  })

  test('nome curto do treino no calendário', () => {
    expect(shortDayName('Treino A')).toBe('A')
    expect(shortDayName('treino  b2')).toBe('b2')
    expect(shortDayName('Pull 1 — Principal (front lever)')).toBe('Pull 1')
    expect(shortDayName('Legs — Principal')).toBe('Legs')
    expect(shortDayName('Superior (força)')).toBe('Superior')
    expect(shortDayName('Peito e tríceps')).toBe('Peito e tríceps')
    expect(shortDayName('')).toBe('')
  })
})
