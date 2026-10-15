// Aderência da dieta (sem Firebase), testada em nutrition.test.js.
// stats/nutrition = { days: { 'YYYY-MM-DD': { kcal, proteinG, goalKcal, inTarget } } }: um resumo por dia com
// comida, nos últimos 120 dias. "Na meta" = kcal dentro de ±10% da meta de kcal do dia (a que o dia guardou;
// sem ela, a vigente). Muda no mesmo batch do dia de comida (food/store.js) e é refeito do zero por
// scripts/rebuild-stats.mjs (buildNutritionStats), com as mesmas funções.
import { itemsOf } from '../food/day.js'
import { round1 } from '../food/quantity.js'
import { sumTotals } from '../food/totals.js'
import { addDays, isoWeekKey, weekStart } from '../training/dates.js'

export const NUTRITION_DAYS = 120
export const TARGET_BAND = 0.1
// Sem saber o que o resumo tem: junto com o dia, apaga os 30 dias que acabaram de sair da janela.
export const BLIND_PRUNE_DAYS = 30

export function isInTarget(kcal, goalKcal) {
  if (!(goalKcal > 0) || typeof kcal !== 'number') return false
  // Folga mínima: 2400 × 0,1 dá 240,00000000000003 em ponto flutuante.
  return Math.abs(kcal - goalKcal) <= goalKcal * TARGET_BAND + 1e-9
}

// Meta de kcal do dia: a que o dia guardou (goalSnapshot) ou a vigente.
export function dayGoal(day, current) {
  return day?.goalSnapshot ?? current ?? null
}

// Resumo de um dia. Sem item lançado: null (dia sem registro não conta como 0 kcal).
export function dayEntry(day, goal) {
  const items = itemsOf(day)
  if (!items.length) return null
  const totals = sumTotals(items)
  const goalKcal = goal?.kcal > 0 ? goal.kcal : null
  return { kcal: totals.kcal, proteinG: totals.proteinG, goalKcal, inTarget: isInTarget(totals.kcal, goalKcal) }
}

export function windowStart(today) {
  return addDays(today, -(NUTRITION_DAYS - 1))
}

function inWindow(date, today) {
  return date >= windowStart(today) && date <= today
}

const sameEntry = (a, b) => Boolean(a && b) && a.kcal === b.kcal && a.proteinG === b.proteinG && a.goalKcal === b.goalKcal && a.inTarget === b.inTarget

// O que mudar no resumo quando o dia `date` muda: { set, remove } ou null (nada a gravar).
// `known`: o resumo que o aparelho tem; null = sabe que não existe; undefined = não sabe. Conhecido: tira os
// dias que saíram da janela e o próprio dia, se ficou sem item. Desconhecido: só grava junto com um dia
// (nunca um "apagar" solto num resumo que talvez nem exista) e apaga às cegas os que acabaram de sair.
// Dia fora da janela de 120 dias não entra.
export function nutritionChange(known, date, entry, today) {
  const days = known?.days ?? {}
  const start = windowStart(today)
  let set = {}
  if (inWindow(date, today) && entry && !sameEntry(days[date], entry)) set = { [date]: entry }
  if (known === undefined) {
    if (!Object.keys(set).length) return null
    return { set, remove: Array.from({ length: BLIND_PRUNE_DAYS }, (_, index) => addDays(start, -1 - index)) }
  }
  const remove = Object.keys(days).filter((key) => key < start)
  if (inWindow(date, today) && !entry && days[date]) remove.push(date)
  if (!Object.keys(set).length && !remove.length) return null
  return { set, remove }
}

export function applyNutritionChange(known, change) {
  if (!change) return known ?? null
  const days = { ...(known?.days ?? {}), ...change.set }
  for (const date of change.remove) delete days[date]
  return { days }
}

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)

// Do zero, a partir dos dias de comida (recálculo). `goal`: a meta vigente, para dia que não guardou a dele.
export function buildNutritionStats(days, { today, goal = null }) {
  const out = {}
  for (const day of [...(days ?? [])].sort(byDate)) {
    if (!day?.date || !inWindow(day.date, today)) continue
    const entry = dayEntry(day, dayGoal(day, goal))
    if (entry) out[day.date] = entry
  }
  return { days: out }
}

function dateRange(from, to) {
  const out = []
  for (let date = from; date <= to; date = addDays(date, 1)) out.push(date)
  return out
}

// Hoje ainda não acabou: só conta quando já está decidido (na meta, ou já passou do teto da faixa). Abaixo
// da faixa, o dia está em aberto (o jantar ainda vem): fica fora das médias e da aderência.
export function isDecided(entry, date, today) {
  if (!entry) return false
  if (date < today) return true
  return entry.inTarget || (entry.goalKcal > 0 && entry.kcal > entry.goalKcal * (1 + TARGET_BAND) + 1e-9)
}

// Semana do painel do personal: dias na meta sobre os dias que já dá para julgar (os de antes de hoje e
// hoje, se já está decidido). Sem dia para julgar: pct null.
export function weekAdherence(stats, today) {
  const days = stats?.days ?? {}
  const dates = dateRange(weekStart(today), today)
  const judged = dates.filter((date) => date < today || isDecided(days[date], date, today))
  const inTarget = judged.filter((date) => days[date]?.inTarget).length
  const latest = Object.keys(days).sort().at(-1)
  const hasGoal = dates.some((date) => days[date]?.goalKcal > 0) || days[latest]?.goalKcal > 0
  return {
    inTarget,
    judged: judged.length,
    logged: dates.filter((date) => days[date]).length,
    pct: judged.length ? Math.round((inTarget / judged.length) * 100) : null,
    hasGoal: Boolean(hasGoal),
  }
}

// Dieta no período, até hoje: médias dos dias com registro (hoje só se já está decidido), dias na meta e as
// barras do gráfico. Semana e Mês: kcal por dia (com a faixa da meta do dia). Geral: dias na meta por
// semana, desde a primeira semana com registro (dentro dos 120 dias).
export function dietReport(stats, period, today) {
  const days = stats?.days ?? {}
  const start = windowStart(today)
  const logged = Object.keys(days).filter((date) => inWindow(date, today)).sort()
  const from = period.id === 'geral' ? (logged[0] ?? today) : period.from < start ? start : period.from
  const to = period.id === 'geral' ? today : period.to > today ? today : period.to
  const dates = from <= to ? dateRange(from, to) : []
  const entries = dates.filter((date) => isDecided(days[date], date, today)).map((date) => days[date])
  const mean = (list, key) => (list.length ? list.reduce((sum, entry) => sum + entry[key], 0) / list.length : null)
  const kcal = mean(entries, 'kcal')
  const protein = mean(entries, 'proteinG')
  const open = dates.includes(today) && days[today] && !isDecided(days[today], today, today) ? days[today] : null
  const summary = {
    elapsed: dates.length - (open ? 1 : 0),
    logged: entries.length,
    inTarget: entries.filter((entry) => entry.inTarget).length,
    withGoal: entries.filter((entry) => entry.goalKcal > 0).length,
    avgKcal: kcal == null ? null : Math.round(kcal),
    avgProteinG: protein == null ? null : round1(protein),
    from: dates[0] ?? null,
    open,
  }
  if (period.id === 'geral') {
    const weeks = []
    if (logged.length) {
      for (let week = weekStart(logged[0]); week <= today; week = addDays(week, 7)) {
        const inWeek = dateRange(week, addDays(week, 6)).map((date) => days[date]).filter(Boolean)
        weeks.push({ key: isoWeekKey(week), start: week, value: inWeek.filter((entry) => entry.inTarget).length, logged: inWeek.length, current: week === weekStart(today) })
      }
    }
    return { ...summary, unit: 'semana', bars: weeks }
  }
  const all = dateRange(period.from, period.to)
  const bars = all.map((date) => {
    const entry = days[date]
    let state = date > today ? 'future' : 'empty'
    if (entry) state = !isDecided(entry, date, today) ? 'open' : entry.inTarget ? 'in' : 'out'
    return { key: date, date, value: entry?.kcal ?? null, goalKcal: entry?.goalKcal ?? null, state }
  })
  return { ...summary, unit: 'dia', bars }
}
