import { describe, expect, test } from 'vitest'
import { allowsAssist, allowsHeight, assistFromPraxis, assistLabel, assistLoad, assistText, cleanAssist, cleanHeight, toggleBand } from './assist.js'
import { formatRecordValue, formatSet } from './format.js'
import { nextSet, prefillSets } from './prefill.js'
import { markRecords } from './records.js'
import { sanitizeSet } from './session.js'
import { bestFromEntries, compactSets, historyEntry } from './stats.js'

describe('elástico e altura por série', () => {
  test('limpa: só chaves conhecidas, sem repetir, do mais forte ao mais fino, no máximo 3', () => {
    expect(cleanAssist(['thin', 'medium'])).toEqual(['medium', 'thin'])
    expect(cleanAssist(['medium', 'medium', 'xx', 'thin'])).toEqual(['medium', 'thin'])
    expect(cleanAssist(['thin', 'medium', 'strong', 'xstrong'])).toEqual(['xstrong', 'strong', 'medium'])
    expect(cleanAssist([])).toBeNull()
    expect(cleanAssist('medium')).toBeNull()
    expect(cleanHeight('waist')).toBe('waist')
    expect(cleanHeight('joelho')).toBeNull()
  })

  test('texto e carga de ajuda', () => {
    expect(assistLabel(['thin', 'medium'])).toBe('médio + fino')
    expect(assistLabel(['xstrong'])).toBe('extra forte')
    expect(assistText({ assist: ['medium'], height: 'waist' })).toBe('médio, cintura')
    expect(assistText({ reps: 3 })).toBe('')
    expect(assistLoad({ assist: ['medium', 'thin'] })).toBe(3)
    expect(assistLoad({})).toBe(0)
  })

  test('toggle monta combinação e tira', () => {
    expect(toggleBand(null, 'medium')).toEqual(['medium'])
    expect(toggleBand(['medium'], 'thin')).toEqual(['medium', 'thin'])
    expect(toggleBand(['medium', 'thin'], 'medium')).toEqual(['thin'])
    expect(toggleBand(['thin'], 'thin')).toBeNull()
  })

  test('onde aparece', () => {
    expect(allowsAssist('reps')).toBe(true)
    expect(allowsAssist('duration')).toBe(true)
    expect(allowsAssist('weight_reps')).toBe(false)
    expect(allowsHeight('barra-fixa-explosiva')).toBe(true)
    expect(allowsHeight('archer-pull-up')).toBe(false)
  })

  test('sanitizeSet guarda elástico e altura válidos e descarta o resto', () => {
    expect(sanitizeSet({ type: 'work', reps: 3, assist: ['thin', 'medium'], height: 'waist', done: true, doneAt: 5 }, 'reps')).toEqual({
      type: 'work',
      reps: 3,
      assist: ['medium', 'thin'],
      height: 'waist',
      done: true,
      doneAt: 5,
    })
    const clean = sanitizeSet({ type: 'work', reps: 5, assist: null, height: 'joelho', done: false }, 'reps')
    expect(clean).toEqual({ type: 'work', reps: 5, done: false })
    expect('assist' in clean).toBe(false)
  })

  test('sessão antiga (sem campo) continua igual', () => {
    expect(sanitizeSet({ type: 'work', reps: 8, done: true }, 'reps')).toEqual({ type: 'work', reps: 8, done: true })
    expect(formatSet({ reps: 8 }, 'reps')).toBe('8 reps')
  })

  test('pré-preenche com o elástico e a altura da última vez', () => {
    const last = [
      { type: 'work', reps: 3, assist: ['medium'], height: 'waist' },
      { type: 'work', reps: 3, assist: ['thin'], height: 'navel' },
    ]
    expect(prefillSets({ sets: 2, repMin: 3 }, last, 'reps')).toEqual([
      { type: 'work', reps: 3, assist: ['medium'], height: 'waist', done: false },
      { type: 'work', reps: 3, assist: ['thin'], height: 'navel', done: false },
    ])
    expect(nextSet([{ type: 'work', reps: 6, assist: ['xstrong'], done: true }], {}, 'reps')).toEqual({
      type: 'work',
      reps: 6,
      assist: ['xstrong'],
      done: false,
    })
  })

  test('histórico do exercício guarda o elástico', () => {
    expect(compactSets([{ type: 'work', reps: 5, assist: ['medium', 'thin'], done: true }, { type: 'work', reps: 9, done: false }], 'reps')).toEqual([
      { type: 'work', reps: 5, assist: ['medium', 'thin'] },
    ])
  })

  test('mostra junto das repetições', () => {
    expect(formatSet({ reps: 5, assist: ['medium', 'thin'] }, 'reps')).toBe('5 reps (médio + fino)')
    expect(formatSet({ reps: 3, assist: ['medium'], height: 'waist' }, 'reps')).toBe('3 reps (médio, cintura)')
  })

  test('primeira vez com elástico só marca a referência (histórico antigo sem elástico não conta)', () => {
    const assisted = markRecords([{ type: 'work', reps: 8, assist: ['xstrong'], done: true }], { reps: 6 })
    expect(assisted.records).toEqual([])
    expect(assisted.sets[0].pr).toBeUndefined()
  })

  test('recorde = mesma repetição com menos elástico; mais repetição com mais elástico não conta', () => {
    // Barra arqueira em 19/10: extra forte 5, médio + fino 5, médio 3, extra forte 6.
    const day1 = [
      { type: 'work', reps: 5, assist: ['xstrong'], done: true },
      { type: 'work', reps: 5, assist: ['medium', 'thin'], done: true },
      { type: 'work', reps: 3, assist: ['medium'], done: true },
      { type: 'work', reps: 6, assist: ['xstrong'], done: true },
    ]
    const best = bestFromEntries([historyEntry({ sessionId: 'a', date: '2026-10-19', sets: day1, tracking: 'reps' })])
    expect(best.assist).toEqual({ 4: 6, 3: 5, 2: 3 })
    // 26/10: fino 3 (menos ajuda que médio, mesmas 3 reps: recorde), extra forte 8 (mais reps no mesmo
    // elástico: recorde), extra forte 6 (não supera nada).
    const day2 = markRecords(
      [
        { type: 'work', reps: 3, assist: ['thin'], done: true },
        { type: 'work', reps: 8, assist: ['xstrong'], done: true },
        { type: 'work', reps: 6, assist: ['xstrong'], done: true },
      ],
      best,
    )
    expect(day2.sets.map((set) => set.pr ?? null)).toEqual([['reps'], ['reps'], null])
    // Mais elástico (forte) com mais repetição que o médio + fino: 5 reps já tinham saído com menos ajuda.
    const heavier = markRecords([{ type: 'work', reps: 4, assist: ['strong'], done: true }], best)
    expect(heavier.records).toEqual([])
  })

  test('recorde com elástico aparece com o elástico no texto', () => {
    const best = { reps: 5, assist: { 2: 3 } }
    const { records } = markRecords([{ type: 'work', reps: 3, assist: ['thin'], done: true }], best)
    expect(records).toEqual([{ kind: 'reps', value: 3, before: 0, assist: ['thin'] }])
    expect(formatRecordValue(records[0])).toBe('3 reps com elástico fino')
  })

  test('sem elástico, exercício sem a marca nova segue o recorde de sempre', () => {
    const free = markRecords([{ type: 'work', reps: 8, done: true }], { reps: 6 })
    expect(free.records.map((record) => record.kind)).toEqual(['reps'])
  })

  test('sessão sem elástico depois da primeira com elástico entra como ajuda zero', () => {
    const entries = [
      historyEntry({ sessionId: 'a', date: '2026-10-19', sets: [{ type: 'work', reps: 5, assist: ['medium'], done: true }], tracking: 'reps' }),
      historyEntry({ sessionId: 'b', date: '2026-10-26', sets: [{ type: 'work', reps: 2, done: true }], tracking: 'reps' }),
    ]
    expect(bestFromEntries(entries).assist).toEqual({ 0: 2, 2: 5 })
    expect(bestFromEntries([entries[1]]).assist).toBeUndefined()
  })

  test('band_level da Praxis', () => {
    expect(assistFromPraxis('light')).toEqual(['thin'])
    expect(assistFromPraxis('extra_heavy')).toEqual(['xstrong'])
    expect(assistFromPraxis('none')).toBeNull()
    expect(assistFromPraxis(null)).toBeNull()
  })
})
