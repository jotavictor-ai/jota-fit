import { describe, expect, test } from 'vitest'
import { addItems, emptyDay, removeItem, updateItem } from '../food/day.js'
import { addDays } from '../training/dates.js'
import { periodOf } from './training.js'
import {
  NUTRITION_DAYS,
  applyNutritionChange,
  buildNutritionStats,
  dayEntry,
  dayGoal,
  dietReport,
  isInTarget,
  nutritionChange,
  weekAdherence,
  windowStart,
} from './nutrition.js'

const TODAY = '2026-10-15' // quinta
const GOAL = { kcal: 2400, proteinG: 150, carbsG: 280, fatG: 70, fiberG: 30, waterMl: 2500 }

let ids = 0
function item(kcal, proteinG = 20, extra = {}) {
  ids += 1
  return {
    id: `it${ids}`,
    slot: 'almoco',
    foodId: 'f1',
    name: 'Prato',
    brand: null,
    qty: { servings: 1 },
    per: { label: '1 prato', grams: null, kcal, proteinG, carbsG: 0, fatG: 0, fiberG: 0 },
    kcal,
    proteinG,
    carbsG: 0,
    fatG: 0,
    fiberG: 0,
    source: 'proprio',
    createdAt: ids,
    ...extra,
  }
}

const day = (date, items, goalSnapshot = null) => ({ date, items, waterMl: 0, totals: null, goalSnapshot })
const entry = (kcal, goalKcal = 2400, proteinG = 140) => ({ kcal, proteinG, goalKcal, inTarget: isInTarget(kcal, goalKcal) })

describe('na meta: kcal dentro de ±10% da meta do dia', () => {
  test('limites da faixa', () => {
    expect(isInTarget(2400, 2400)).toBe(true)
    expect(isInTarget(2160, 2400)).toBe(true) // −10%
    expect(isInTarget(2640, 2400)).toBe(true) // +10%
    expect(isInTarget(2159, 2400)).toBe(false)
    expect(isInTarget(2641, 2400)).toBe(false)
    expect(isInTarget(1800, null)).toBe(false)
    expect(isInTarget(0, 0)).toBe(false)
  })

  test('resumo do dia: kcal e proteína dos itens, meta do dia ou a vigente; sem item não conta', () => {
    const lunch = day('2026-10-14', [item(1200, 60), item(1000, 70.4)])
    expect(dayEntry(lunch, GOAL)).toEqual({ kcal: 2200, proteinG: 130.4, goalKcal: 2400, inTarget: true })
    expect(dayEntry(lunch, null)).toEqual({ kcal: 2200, proteinG: 130.4, goalKcal: null, inTarget: false })
    expect(dayEntry(day('2026-10-14', []), GOAL)).toBeNull()
    // O dia que guardou a meta dele vale contra ela, não contra a de hoje.
    const old = day('2026-09-01', [item(1900)], { ...GOAL, kcal: 1800 })
    expect(dayGoal(old, GOAL).kcal).toBe(1800)
    expect(dayGoal(day('2026-09-01', []), GOAL).kcal).toBe(2400)
  })
})

describe('stats/nutrition incremental', () => {
  test('dia novo entra; mesmo resumo não grava de novo; dia esvaziado sai (se o aparelho sabe dele)', () => {
    const first = nutritionChange(null, TODAY, entry(2300), TODAY)
    expect(first).toEqual({ set: { [TODAY]: entry(2300) }, remove: [] })
    const stats = applyNutritionChange(null, first)
    expect(nutritionChange(stats, TODAY, entry(2300), TODAY)).toBeNull()
    expect(nutritionChange(stats, TODAY, null, TODAY)).toEqual({ set: {}, remove: [TODAY] })
    expect(applyNutritionChange(stats, nutritionChange(stats, TODAY, null, TODAY))).toEqual({ days: {} })
    // Resumo que não existe (null): nada a tirar.
    expect(nutritionChange(null, TODAY, null, TODAY)).toBeNull()
  })

  test('sem saber o resumo (undefined): grava o dia e apaga às cegas os 30 dias que acabaram de sair; nunca um "apagar" solto', () => {
    const change = nutritionChange(undefined, TODAY, entry(2300), TODAY)
    expect(change.set).toEqual({ [TODAY]: entry(2300) })
    expect(change.remove).toHaveLength(30)
    expect(change.remove[0]).toBe(addDays(windowStart(TODAY), -1))
    expect(change.remove.at(-1)).toBe(addDays(windowStart(TODAY), -30))
    expect(nutritionChange(undefined, TODAY, null, TODAY)).toBeNull()
  })

  test(`janela de ${NUTRITION_DAYS} dias: tira os que saíram; dia fora da janela não entra`, () => {
    expect(windowStart(TODAY)).toBe(addDays(TODAY, -119))
    const known = { days: { [addDays(TODAY, -120)]: entry(2000), [addDays(TODAY, -119)]: entry(2100), '2026-10-01': entry(2400) } }
    const change = nutritionChange(known, TODAY, entry(2300), TODAY)
    expect(change.remove).toEqual([addDays(TODAY, -120)])
    expect(Object.keys(applyNutritionChange(known, change).days).sort()).toEqual([addDays(TODAY, -119), '2026-10-01', TODAY])
    expect(nutritionChange({ days: {} }, addDays(TODAY, -130), entry(2300), TODAY)).toBeNull()
  })

  test('recálculo do zero bate com o incremental do app (lançar, mudar quantidade, remover, esvaziar um dia)', () => {
    const goalByDay = (date) => (date === TODAY ? GOAL : null)
    let stats = null
    const daysState = {}
    // Como useDayActions: parte do dia carregado, aplica a mudança, grava o resumo com a meta do dia.
    const change = (date, mutate, snapshot) => {
      const before = daysState[date] ?? emptyDay(date)
      const next = { ...mutate(before), goalSnapshot: snapshot ?? before.goalSnapshot ?? null }
      daysState[date] = next
      stats = applyNutritionChange(stats, nutritionChange(stats, date, dayEntry(next, dayGoal(next, goalByDay(date) ?? GOAL)), TODAY))
    }
    const rice = item(800, 20)
    const chicken = item(1000, 80)
    change('2026-10-13', (d) => addItems(d, [rice, chicken]))
    change('2026-10-13', (d) => updateItem(d, chicken.id, { quantity: { servings: 1.5 } }))
    change('2026-10-14', (d) => addItems(d, [item(2500, 150)]), { ...GOAL, kcal: 2000 })
    const snack = item(300, 10)
    change(TODAY, (d) => addItems(d, [snack]), GOAL)
    change(TODAY, (d) => removeItem(d, snack.id), GOAL)
    change('2026-10-12', (d) => addItems(d, [item(2350, 140)]))
    expect(stats).toEqual(buildNutritionStats(Object.values(daysState), { today: TODAY, goal: GOAL }))
    expect(Object.keys(stats.days).sort()).toEqual(['2026-10-12', '2026-10-13', '2026-10-14'])
    expect(stats.days['2026-10-13']).toMatchObject({ kcal: 2300, proteinG: 140, inTarget: true })
    expect(stats.days['2026-10-14']).toMatchObject({ kcal: 2500, goalKcal: 2000, inTarget: false })
  })

  test('recálculo ignora dias fora da janela e sem item', () => {
    const stats = buildNutritionStats([day(addDays(TODAY, -150), [item(2000)]), day('2026-10-10', []), day('2026-10-11', [item(2400)])], { today: TODAY, goal: GOAL })
    expect(stats).toEqual({ days: { '2026-10-11': { kcal: 2400, proteinG: 20, goalKcal: 2400, inTarget: true } } })
  })
})

describe('aderência da semana (painel do personal)', () => {
  const stats = { days: { '2026-10-12': entry(2300), '2026-10-13': entry(3000), '2026-10-15': entry(1200) } }

  test('dias julgados = os de antes de hoje; hoje só conta quando está decidido (na meta ou acima do teto)', () => {
    // seg na meta, ter acima, qua sem registro, qui (hoje) ainda abaixo: 1 de 3 dias.
    expect(weekAdherence(stats, TODAY)).toEqual({ inTarget: 1, judged: 3, logged: 3, pct: 33, hasGoal: true })
    const done = { days: { ...stats.days, '2026-10-15': entry(2350) } }
    expect(weekAdherence(done, TODAY)).toEqual({ inTarget: 2, judged: 4, logged: 3, pct: 50, hasGoal: true })
    const over = { days: { ...stats.days, '2026-10-15': entry(2700) } }
    expect(weekAdherence(over, TODAY)).toMatchObject({ inTarget: 1, judged: 4, pct: 25 })
  })

  test('segunda de manhã sem nada para julgar: pct null; sem meta conhecida: hasGoal false', () => {
    expect(weekAdherence(stats, '2026-10-19')).toMatchObject({ judged: 0, pct: null, hasGoal: true })
    expect(weekAdherence({ days: { '2026-10-12': entry(2000, null) } }, TODAY)).toMatchObject({ hasGoal: false, pct: 0 })
    expect(weekAdherence(null, TODAY)).toMatchObject({ judged: 3, inTarget: 0, logged: 0, hasGoal: false })
  })
})

describe('dieta no período (relatório)', () => {
  const stats = {
    days: {
      '2026-09-30': entry(2500, 2400, 150),
      '2026-10-06': entry(2000, 2400, 120),
      '2026-10-12': entry(2300, 2400, 140),
      '2026-10-13': entry(2700, 2400, 160),
      '2026-10-14': entry(2400, 2400, 150),
    },
  }

  test('Semana: médias dos dias com registro, dias na meta e kcal por dia de seg a dom', () => {
    const report = dietReport(stats, periodOf('semana', TODAY), TODAY)
    expect(report).toMatchObject({ elapsed: 4, logged: 3, inTarget: 2, withGoal: 3, avgKcal: 2467, avgProteinG: 150, unit: 'dia', open: null })
    expect(report.bars.map((bar) => bar.state)).toEqual(['in', 'out', 'in', 'empty', 'future', 'future', 'future'])
    expect(report.bars[0]).toMatchObject({ date: '2026-10-12', value: 2300, goalKcal: 2400 })
  })

  test('hoje abaixo da faixa fica em aberto: fora das médias e dos dias, barra "open"', () => {
    const withBreakfast = { days: { ...stats.days, [TODAY]: entry(380, 2400, 22) } }
    const report = dietReport(withBreakfast, periodOf('semana', TODAY), TODAY)
    expect(report).toMatchObject({ elapsed: 3, logged: 3, inTarget: 2, avgKcal: 2467, open: { kcal: 380 } })
    expect(report.bars[3]).toMatchObject({ date: TODAY, state: 'open', value: 380 })
    // Já acima do teto: decidido (fora da meta) e entra.
    const late = dietReport({ days: { ...stats.days, [TODAY]: entry(2800) } }, periodOf('semana', TODAY), TODAY)
    expect(late).toMatchObject({ logged: 4, inTarget: 2, open: null })
    expect(late.bars[3].state).toBe('out')
  })

  test('Mês: do dia 1 a hoje; Geral: dias na meta por semana desde a primeira com registro', () => {
    const month = dietReport(stats, periodOf('mes', TODAY), TODAY)
    expect(month).toMatchObject({ elapsed: 15, logged: 4, inTarget: 2 })
    expect(month.bars).toHaveLength(31)
    const all = dietReport(stats, periodOf('geral', TODAY), TODAY)
    expect(all).toMatchObject({ logged: 5, inTarget: 3, from: '2026-09-30', unit: 'semana' })
    expect(all.bars.map((bar) => [bar.key, bar.value, bar.logged])).toEqual([
      ['2026-W40', 1, 1],
      ['2026-W41', 0, 1],
      ['2026-W42', 2, 3],
    ])
    expect(all.bars.at(-1).current).toBe(true)
  })

  test('sem registro: médias nulas e nenhuma barra no Geral', () => {
    const empty = dietReport({ days: {} }, periodOf('geral', TODAY), TODAY)
    expect(empty).toMatchObject({ logged: 0, avgKcal: null, avgProteinG: null, bars: [] })
    expect(dietReport(null, periodOf('semana', TODAY), TODAY)).toMatchObject({ logged: 0, inTarget: 0 })
  })
})
