import { describe, expect, test } from 'vitest'
import {
  BLIND_PRUNE_MONTHS,
  applyStatsChange,
  buildSupplementStats,
  lastTaken,
  monthReport,
  monthsOf,
  removeItemFromStats,
  sinceOf,
  statsChange,
  streakOf,
  takenDates,
  takenOn,
  weekAdherence,
  windowStartMonth,
} from './history.js'

const TODAY = '2026-10-15' // quinta
const item = (id, overrides = {}) => ({ id, kind: 'suplemento', name: id, dose: '', moment: 'manha', schedule: { type: 'diario' }, note: null, active: true, order: 0, since: '2026-08-13', ...overrides })
const statsWith = (itemId, monthDays) => ({ items: { [itemId]: { monthDays } } })

describe('o resumo muda por delta', () => {
  test('marcar: o dia do mês do item; o resumo conhecido tira os meses que saíram da janela de 12', () => {
    expect(windowStartMonth(TODAY)).toBe('2025-11')
    const known = { items: { a: { monthDays: { '2025-09': ['01'], '2026-10': ['14'] } }, b: { monthDays: { '2025-10': ['31'] } } } }
    const change = statsChange(known, { itemId: 'a', date: TODAY, taken: true, today: TODAY })
    expect(change).toEqual({
      itemId: 'a',
      month: '2026-10',
      day: '15',
      taken: true,
      prune: [
        { itemId: 'a', month: '2025-09' },
        { itemId: 'b', month: '2025-10' },
      ],
    })
    expect(applyStatsChange(known, change)).toEqual({ items: { a: { monthDays: { '2026-10': ['14', '15'] } }, b: { monthDays: {} } } })
  })

  test('sem saber o resumo (offline, sem cópia): apaga às cegas só os meses do item que acabaram de sair', () => {
    const change = statsChange(undefined, { itemId: 'a', date: TODAY, taken: true, today: TODAY })
    expect(change.prune).toEqual([
      { itemId: 'a', month: '2025-10' },
      { itemId: 'a', month: '2025-09' },
      { itemId: 'a', month: '2025-08' },
    ])
    expect(change.prune).toHaveLength(BLIND_PRUNE_MONTHS)
    // Resumo que não existe ainda (null): o primeiro toque cria.
    expect(applyStatsChange(null, statsChange(null, { itemId: 'a', date: TODAY, taken: true, today: TODAY }))).toEqual(statsWith('a', { '2026-10': ['15'] }))
  })

  test('desmarcar tira o dia; mês vazio sai; dia fora da janela ou no futuro não mexe no resumo', () => {
    const known = statsWith('a', { '2026-10': ['15'], '2026-09': ['30'] })
    expect(applyStatsChange(known, statsChange(known, { itemId: 'a', date: TODAY, taken: false, today: TODAY }))).toEqual(statsWith('a', { '2026-09': ['30'] }))
    expect(statsChange(known, { itemId: 'a', date: '2025-10-31', taken: true, today: TODAY })).toBeNull()
    expect(statsChange(known, { itemId: 'a', date: '2026-10-16', taken: true, today: TODAY })).toBeNull()
    expect(statsChange(known, { itemId: 'a', date: 'hoje', taken: true, today: TODAY })).toBeNull()
    expect(applyStatsChange(known, null)).toBe(known)
  })

  test('marcar duas vezes o mesmo dia não duplica; dias ficam em ordem', () => {
    let stats = null
    for (const date of ['2026-10-15', '2026-10-03', '2026-10-15']) stats = applyStatsChange(stats, statsChange(stats, { itemId: 'a', date, taken: true, today: TODAY }))
    expect(stats).toEqual(statsWith('a', { '2026-10': ['03', '15'] }))
  })

  test('item apagado sai do resumo inteiro', () => {
    expect(removeItemFromStats({ items: { a: { monthDays: {} }, b: { monthDays: {} } } }, 'a')).toEqual({ items: { b: { monthDays: {} } } })
    expect(removeItemFromStats(null, 'a')).toBeNull()
  })

  test('do zero, a partir dos dias: só os 12 meses, só marcação válida, sem repetir', () => {
    const days = [
      { date: '2026-08-21', taken: { creatina: { at: 1 }, maca: { at: 2 } } },
      { date: '2026-08-25', taken: { creatina: { at: 3 }, lixo: true } },
      { date: '2025-10-30', taken: { creatina: { at: 4 } } },
      { date: '2026-10-16', taken: { creatina: { at: 5 } } },
      { date: 'ontem', taken: { creatina: { at: 6 } } },
      { date: '2026-08-02', taken: {} },
    ]
    expect(buildSupplementStats(days, { today: TODAY })).toEqual({
      items: {
        creatina: { monthDays: { '2026-08': ['21', '25'] } },
        maca: { monthDays: { '2026-08': ['21'] } },
      },
    })
  })
})

describe('ler o histórico do item', () => {
  const stats = statsWith('a', { '2026-08': ['25', '21'], '2026-10': ['15', '01'], bobagem: ['01'], '2026-09': 'x' })

  test('dias tomados em ordem, tomado num dia, última vez', () => {
    expect(takenDates(stats, 'a')).toEqual(['2026-08-21', '2026-08-25', '2026-10-01', '2026-10-15'])
    expect(takenOn(stats, 'a', '2026-08-21')).toBe(true)
    expect(takenOn(stats, 'a', '2026-08-22')).toBe(false)
    expect(lastTaken(stats, 'a')).toBe('2026-10-15')
    expect(lastTaken(stats, 'b')).toBeNull()
    expect(lastTaken(null, 'a')).toBeNull()
  })

  test('desde quando conta: o cadastro, ou a primeira marcação se veio antes', () => {
    expect(sinceOf(item('a', { since: '2026-09-01' }), stats)).toBe('2026-08-21')
    expect(sinceOf(item('a', { since: '2026-08-13' }), stats)).toBe('2026-08-13')
    expect(sinceOf(item('b', { since: null }), stats)).toBeNull()
  })

  test('meses do calendário: do primeiro com dado até o de hoje, no máximo 12', () => {
    expect(monthsOf(stats, item('a'), TODAY)).toEqual(['2026-08', '2026-09', '2026-10'])
    expect(monthsOf(null, item('a', { since: '2026-10-15' }), TODAY)).toEqual(['2026-10'])
    expect(monthsOf(null, item('a', { since: '2024-01-01' }), TODAY)).toHaveLength(12)
  })
})

describe('mês do item: calendário e % dos dias previstos', () => {
  test('todo dia: conta do cadastro até ontem, e hoje só se já tomou', () => {
    const daily = item('a', { since: '2026-10-05' })
    const stats = statsWith('a', { '2026-10': ['05', '06', '07', '10'] })
    // 5 a 14 = 10 dias previstos, 4 tomados; hoje (15) ainda em aberto.
    expect(monthReport(stats, daily, '2026-10', TODAY)).toMatchObject({ takenDays: 4, due: 10, done: 4, pct: 40 })
    const withToday = statsWith('a', { '2026-10': ['05', '06', '07', '10', '15'] })
    expect(monthReport(withToday, daily, '2026-10', TODAY)).toMatchObject({ takenDays: 5, due: 11, done: 5, pct: 45 })
  })

  test('calendário de segunda a domingo: tomado, hoje, futuro, antes do cadastro, fora do mês', () => {
    const report = monthReport(statsWith('a', { '2026-10': ['05', '15'] }), item('a', { since: '2026-10-05' }), '2026-10', TODAY)
    expect(report.cells).toHaveLength(35)
    expect(report.cells[0]).toMatchObject({ date: '2026-09-28', inMonth: false })
    const cell = (date) => report.cells.find((entry) => entry.date === date)
    expect(cell('2026-10-04')).toMatchObject({ before: true, taken: false, scheduled: true })
    expect(cell('2026-10-05')).toMatchObject({ before: false, taken: true })
    expect(cell('2026-10-15')).toMatchObject({ today: true, taken: true, future: false })
    expect(cell('2026-10-16')).toMatchObject({ future: true })
  })

  test('dias da semana: só os dias previstos contam; tomar fora do dia não passa de 100%', () => {
    const mwf = item('a', { schedule: { type: 'dias', days: [0, 2, 4] }, since: '2026-10-01' })
    // Previstos de 1 a 14/out: 2 (sex), 5, 7, 9, 12, 14 = 6; tomou 2, 5, 7 e também 8 (quinta, fora).
    const report = monthReport(statsWith('a', { '2026-10': ['02', '05', '07', '08'] }), mwf, '2026-10', TODAY)
    expect(report).toMatchObject({ takenDays: 4, due: 6, done: 3, pct: 50 })
    expect(report.cells.find((cell) => cell.date === '2026-10-08')).toMatchObject({ taken: true, scheduled: false })
  })

  test('quando precisar: só quantas vezes no mês, sem previsto nem %', () => {
    const report = monthReport(statsWith('m', { '2026-10': ['03', '09'] }), item('m', { schedule: { type: 'quando_precisar' } }), '2026-10', TODAY)
    expect(report).toMatchObject({ takenDays: 2, due: null, done: null, pct: null })
    expect(report.cells.every((cell) => !cell.scheduled)).toBe(true)
  })

  test('mês sem dia previsto ainda (item novo hoje, não tomou): sem %', () => {
    expect(monthReport(null, item('a', { since: TODAY }), '2026-10', TODAY)).toMatchObject({ due: 0, pct: null })
  })
})

describe('sequência', () => {
  test('dias previstos seguidos até hoje; hoje em aberto não quebra; falta quebra', () => {
    const daily = item('a')
    expect(streakOf(statsWith('a', { '2026-10': ['12', '13', '14'] }), daily, TODAY)).toBe(3)
    expect(streakOf(statsWith('a', { '2026-10': ['12', '13', '14', '15'] }), daily, TODAY)).toBe(4)
    expect(streakOf(statsWith('a', { '2026-10': ['11', '13', '14'] }), daily, TODAY)).toBe(2)
    expect(streakOf(statsWith('a', { '2026-10': ['15'] }), daily, TODAY)).toBe(1)
    expect(streakOf(null, daily, TODAY)).toBe(0)
  })

  test('dias da semana: dia fora da frequência não quebra; atravessa o mês', () => {
    const mwf = item('a', { schedule: { type: 'dias', days: [0, 2, 4] } })
    // Seg 28/9, qua 30/9, sex 2/10, seg 5, qua 7, sex 9, seg 12, qua 14 (hoje é quinta, fora).
    const stats = { items: { a: { monthDays: { '2026-09': ['28', '30'], '2026-10': ['02', '05', '07', '09', '12', '14'] } } } }
    expect(streakOf(stats, mwf, TODAY)).toBe(8)
  })

  test('marcação de antes do cadastro conta (marcou ontem ao cadastrar hoje); "quando precisar" não tem sequência', () => {
    expect(streakOf(statsWith('a', { '2026-10': ['13', '14'] }), item('a', { since: '2026-10-14' }), TODAY)).toBe(2)
    expect(streakOf(statsWith('a', { '2026-10': ['14'] }), item('a', { since: '2026-10-14' }), TODAY)).toBe(1)
    expect(streakOf(statsWith('m', { '2026-10': ['14'] }), item('m', { schedule: { type: 'quando_precisar' } }), TODAY)).toBeNull()
  })
})

describe('semana para o personal', () => {
  test('tomados sobre os previstos já julgáveis; hoje conta só se tomou; "quando precisar" só as vezes; pausado fora', () => {
    const items = [
      item('esc', { kind: 'medicamento', order: 0 }),
      item('cre', { order: 1 }),
      item('omega', { order: 2, schedule: { type: 'dias', days: [0, 2, 4] } }),
      item('nova', { order: 3, since: '2026-10-14' }),
      item('maca', { order: 4, schedule: { type: 'quando_precisar' } }),
      item('pausado', { order: 5, active: false }),
    ]
    const stats = {
      items: {
        esc: { monthDays: { '2026-10': ['12', '13', '14', '15'] } },
        cre: { monthDays: { '2026-10': ['12', '14'] } },
        omega: { monthDays: { '2026-10': ['12', '13', '14'] } },
        maca: { monthDays: { '2026-10': ['13', '15'] } },
        pausado: { monthDays: { '2026-10': ['12'] } },
      },
    }
    const week = weekAdherence(items, stats, TODAY)
    expect(week.rows.map((row) => [row.item.id, row.done, row.due])).toEqual([
      ['esc', 4, 4],
      ['cre', 2, 3],
      ['omega', 2, 2],
      ['nova', 0, 1],
    ])
    expect(week.rows[1].days.map((day) => day.state)).toEqual(['taken', 'missed', 'taken', 'open', 'future', 'future', 'future'])
    expect(week.rows[2].days.map((day) => day.state)).toEqual(['taken', 'extra', 'taken', 'off', 'future', 'off', 'off'])
    expect(week.rows[3].days.map((day) => day.state).slice(0, 4)).toEqual(['before', 'before', 'missed', 'open'])
    expect(week.asNeeded.map((entry) => [entry.item.id, entry.count])).toEqual([['maca', 2]])
    expect(week).toMatchObject({ done: 8, due: 10, pct: 80 })
  })

  test('sem item com previsão ou sem dia para julgar: pct null', () => {
    expect(weekAdherence([], null, TODAY)).toMatchObject({ rows: [], due: 0, pct: null })
    expect(weekAdherence([item('a', { since: TODAY })], null, '2026-10-12')).toMatchObject({ due: 0, pct: null })
  })
})
