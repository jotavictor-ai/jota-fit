import { describe, expect, test } from 'vitest'
import { addItems, emptyDay, removeItem } from '../food/day.js'
import { goalOf } from '../food/totals.js'
import { sessionTotals } from '../training/metrics.js'
import { applyEditToTrainingStats, applyToTrainingStats, removeFromTrainingStats } from '../training/stats.js'
import { applyNutritionChange, dayEntry, dayGoal, nutritionChange } from './nutrition.js'
import { canonical, planRebuild, rebuildStats } from './rebuild.js'
import { applyToReports, editReports, removeFromReports } from './training.js'

const TODAY = '2026-10-15'
const PROFILE = { targetKcal: 2400, targetProteinG: 150, targetCarbsG: 280, targetFatG: 70, targetFiberG: 30, targetWaterMl: 2500 }
const PROGRAM = { id: 'p1', days: [{ id: 'dA' }, { id: 'dB' }, { id: 'dC' }] }

const work = (weightKg, reps) => ({ type: 'work', weightKg, reps, done: true })
const BENCH = { itemId: 'i1', exerciseId: 'bench', ex: { name: 'Supino', primary: ['chest'], secondary: ['triceps'], tracking: 'weight_reps' } }
const SQUAT = { itemId: 'i2', exerciseId: 'squat', ex: { name: 'Agachamento', primary: ['quadriceps'], secondary: ['gluteal'], tracking: 'weight_reps' } }

function session(id, date, dayId, sets, extra = {}) {
  const exercises = [{ ...(dayId === 'dC' ? SQUAT : BENCH), sets }]
  return { id, programId: 'p1', dayId, dayName: `Treino ${dayId.slice(1)}`, status: 'done', date, startedAt: Date.parse(`${date}T21:00:00Z`), durationSec: 3000, totals: sessionTotals(exercises), prs: [], exercises, ...extra }
}

const byNewest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.startedAt - a.startedAt)

// O que o app grava aos poucos (service.js e useDayActions), sem Firebase.
function appFlow() {
  const sessions = new Map()
  let training = null
  let reports = null
  const finish = (item) => {
    sessions.set(item.id, item)
    training = applyToTrainingStats(training, item, TODAY, { programDays: PROGRAM.days.length })
    reports = applyToReports(reports, item)
  }
  const edit = (before, after) => {
    sessions.set(after.id, after)
    training = applyEditToTrainingStats(training, before, after, TODAY)
    reports = editReports(reports, before, after)
  }
  const remove = (item) => {
    sessions.delete(item.id)
    const remaining = [...sessions.values()].sort(byNewest)
    training = removeFromTrainingStats(training, item, { remaining, sameDayLeft: remaining.some((other) => other.date === item.date), today: TODAY })
    reports = removeFromReports(reports, item)
  }
  const a = session('a', '2026-09-28', 'dA', [work(40, 10), work(40, 8)], { prs: [{ exerciseId: 'bench', kind: 'weight', value: 40, before: 37.5 }] })
  const b = session('b', '2026-10-01', 'dB', [work(42.5, 8)])
  const c = session('c', '2026-10-05', 'dC', [work(60, 8), work(60, 8)], { durationSec: null, retro: true })
  const d = session('d', '2026-10-08', 'dA', [work(45, 6)], { prs: [{ exerciseId: 'bench', kind: 'weight', value: 45, before: 42.5 }] })
  const e = session('e', '2026-10-13', 'dB', [work(45, 8)])
  for (const item of [a, b, d, c, e]) finish(item)
  const editedB = { ...b, exercises: [{ ...BENCH, sets: [work(42.5, 10), work(42.5, 9)] }], durationSec: 3300 }
  editedB.totals = sessionTotals(editedB.exercises)
  edit(b, editedB)
  remove(e)

  const days = new Map()
  let nutrition
  const change = (date, mutate) => {
    const before = days.get(date) ?? emptyDay(date)
    const goal = date === TODAY ? goalOf(PROFILE) : null
    const next = { ...mutate(before), goalSnapshot: goal ?? before.goalSnapshot ?? null }
    days.set(date, next)
    nutrition = applyNutritionChange(nutrition ?? null, nutritionChange(nutrition ?? null, date, dayEntry(next, dayGoal(next, goal ?? goalOf(PROFILE))), TODAY))
  }
  const item = (id, kcal, proteinG) => ({ id, slot: 'almoco', foodId: 'f', name: 'Prato', brand: null, qty: { servings: 1 }, per: { label: '1 prato', grams: null, kcal, proteinG, carbsG: 0, fatG: 0, fiberG: 0 }, kcal, proteinG, carbsG: 0, fatG: 0, fiberG: 0, source: 'proprio', createdAt: 1 })
  change('2026-10-12', (day) => addItems(day, [item('x1', 1200, 70), item('x2', 1100, 60)]))
  change('2026-10-13', (day) => addItems(day, [item('x3', 2900, 160)]))
  change(TODAY, (day) => addItems(day, [item('x4', 500, 30)]))
  change(TODAY, (day) => removeItem(day, 'x4'))
  return { sessions: [...sessions.values()], foodDays: [...days.values()], training, reports, nutrition }
}

describe('recálculo dos resumos', () => {
  test('bate com o que o app gravou aos poucos (concluir, retroativa, editar, excluir, lançar e remover comida)', () => {
    const app = appFlow()
    const rebuilt = rebuildStats({ sessions: app.sessions, foodDays: app.foodDays, programs: [PROGRAM], profile: PROFILE, today: TODAY })
    expect(rebuilt.sessions).toBe(4)
    expect(rebuilt.training).toEqual(app.training)
    expect(rebuilt.reports).toEqual(app.reports)
    expect(rebuilt.nutrition).toEqual(app.nutrition)
    expect(rebuilt.training.programs.p1).toMatchObject({ days: 3, counts: { dA: 2, dB: 1, dC: 1 }, since: '2026-09-28', last: '2026-10-08', lastCompleted: { dayId: 'dA' } })
  })

  test('idempotente: com os resumos já iguais, nada a gravar', () => {
    const app = appFlow()
    const input = { sessions: app.sessions, foodDays: app.foodDays, programs: [PROGRAM], profile: PROFILE, today: TODAY }
    const first = planRebuild({ ...input, existing: {} })
    expect(first.writes.map((write) => [write.path, write.changed])).toEqual([
      ['stats/training', null],
      ['stats/reports', null],
      ['stats/nutrition', null],
    ])
    const stored = Object.fromEntries(first.writes.map((write) => [write.path.split('/')[1], { ...write.data, updatedAt: { seconds: 1 } }]))
    expect(planRebuild({ ...input, existing: stored })).toMatchObject({ writes: [], skipped: { training: 'igual', reports: 'igual', nutrition: 'igual' } })
  })

  test('resumo de antes da fase 5: só as chaves novas mudam; usuário sem nada não ganha documento vazio', () => {
    const app = appFlow()
    const input = { sessions: app.sessions, foodDays: app.foodDays, programs: [PROGRAM], profile: PROFILE, today: TODAY }
    const legacy = { ...app.training }
    delete legacy.programs
    const plan = planRebuild({ ...input, existing: { training: legacy, reports: app.reports, nutrition: app.nutrition } })
    expect(plan.writes).toEqual([{ path: 'stats/training', data: app.training, changed: ['programs'] }])
    expect(planRebuild({ sessions: [], foodDays: [], programs: [], profile: null, today: TODAY, existing: {} })).toMatchObject({
      writes: [],
      skipped: { training: 'vazio', reports: 'vazio', nutrition: 'vazio' },
    })
  })

  test('JSON canônico: ordem das chaves, updatedAt e undefined não contam', () => {
    expect(canonical({ b: 1, a: { d: [1, { y: 2, x: 1 }], c: undefined }, updatedAt: 5 })).toBe('{"a":{"d":[1,{"x":1,"y":2}]},"b":1}')
  })
})
