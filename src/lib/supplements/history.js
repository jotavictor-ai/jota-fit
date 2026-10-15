// Histórico dos suplementos e remédios (sem Firebase), testado em history.test.js.
// stats/supplements = { items: { [itemId]: { monthDays: { 'YYYY-MM': ['DD', ...] } } } }: os dias tomados de
// cada item nos últimos 12 meses. Muda no mesmo batch da marcação, por deltas (arrayUnion/arrayRemove em
// merge): marcar sem internet e sem cópia do resumo funciona, e dois aparelhos não se apagam. O histórico do
// item, a sequência, o % do mês e a semana que o personal vê saem só dele (1 leitura).
import { addDays, daysBetween, isDateKey, lastDayOfMonth, monthKey, shiftMonth, weekDays, weekStart } from '../training/dates.js'
import { isAsNeeded, scheduledOn, sortItems, takenOf } from './model.js'

export const STATS_MONTHS = 12
// Sem saber o que o resumo tem: junto com a marcação, apaga às cegas os meses do item que acabaram de sair.
export const BLIND_PRUNE_MONTHS = 3

// Primeiro mês guardado ('YYYY-MM'): o mês de hoje e os 11 antes dele.
export function windowStartMonth(today) {
  return shiftMonth(monthKey(today), -(STATS_MONTHS - 1))
}

function monthDaysOf(stats, itemId) {
  const months = stats?.items?.[itemId]?.monthDays
  return months && typeof months === 'object' && !Array.isArray(months) ? months : {}
}

const dayOf = (date) => date.slice(8, 10)

// Datas tomadas do item ('YYYY-MM-DD'), em ordem.
export function takenDates(stats, itemId) {
  const out = []
  for (const [month, days] of Object.entries(monthDaysOf(stats, itemId))) {
    if (!/^\d{4}-\d{2}$/.test(month) || !Array.isArray(days)) continue
    for (const day of days) {
      const date = `${month}-${day}`
      if (isDateKey(date)) out.push(date)
    }
  }
  return [...new Set(out)].sort()
}

export function takenOn(stats, itemId, date) {
  const days = monthDaysOf(stats, itemId)[monthKey(date)]
  return Array.isArray(days) && days.includes(dayOf(date))
}

export function lastTaken(stats, itemId) {
  return takenDates(stats, itemId).at(-1) ?? null
}

// ---------- mudar o resumo ----------

// O que muda no resumo quando o item é marcado (taken) ou desmarcado no dia `date`:
// { itemId, month, day, taken, prune: [{ itemId, month }] } ou null (dia fora dos 12 meses).
// `known`: o resumo que o aparelho tem; null = sabe que não existe; undefined = não sabe. Conhecido: tira os
// meses de qualquer item que saíram da janela. Desconhecido: só os do próprio item que acabaram de sair.
export function statsChange(known, { itemId, date, taken, today }) {
  const start = windowStartMonth(today)
  const month = monthKey(date)
  if (!isDateKey(date) || month < start || date > today) return null
  let prune
  if (known === undefined) prune = Array.from({ length: BLIND_PRUNE_MONTHS }, (_, index) => ({ itemId, month: shiftMonth(start, -1 - index) }))
  else {
    prune = []
    for (const [id, entry] of Object.entries(known?.items ?? {})) {
      for (const old of Object.keys(entry?.monthDays ?? {})) if (old < start) prune.push({ itemId: id, month: old })
    }
  }
  return { itemId, month, day: dayOf(date), taken: Boolean(taken), prune }
}

// O mesmo que o Firestore faz com o delta (o cache da tela muda na hora). Mês que esvazia sai.
export function applyStatsChange(known, change) {
  if (!change) return known ?? null
  const items = Object.fromEntries(Object.entries(known?.items ?? {}).map(([id, entry]) => [id, { monthDays: { ...(entry?.monthDays ?? {}) } }]))
  for (const { itemId, month } of change.prune) if (items[itemId]) delete items[itemId].monthDays[month]
  const target = items[change.itemId] ?? { monthDays: {} }
  const days = new Set(target.monthDays[change.month] ?? [])
  if (change.taken) days.add(change.day)
  else days.delete(change.day)
  if (days.size) target.monthDays[change.month] = [...days].sort()
  else delete target.monthDays[change.month]
  items[change.itemId] = target
  return { items }
}

// Item apagado: sai do resumo inteiro (as marcações antigas ficam nos dias).
export function removeItemFromStats(known, itemId) {
  if (!known) return known ?? null
  const items = { ...(known.items ?? {}) }
  delete items[itemId]
  return { items }
}

// Do zero, a partir das marcações dos dias (migração e recálculo). Só os 12 meses da janela. `itemIds`: os
// itens que existem (marcação de item apagado fica no dia, mas não volta para o resumo).
export function buildSupplementStats(days, { today, itemIds = null }) {
  const start = windowStartMonth(today)
  const known = itemIds ? new Set(itemIds) : null
  const items = {}
  for (const day of days ?? []) {
    const date = day?.date
    if (!isDateKey(date) || monthKey(date) < start || date > today) continue
    for (const itemId of Object.keys(takenOf(day))) {
      if (known && !known.has(itemId)) continue
      items[itemId] ??= { monthDays: {} }
      const list = (items[itemId].monthDays[monthKey(date)] ??= [])
      if (!list.includes(dayOf(date))) list.push(dayOf(date))
    }
  }
  for (const entry of Object.values(items)) for (const list of Object.values(entry.monthDays)) list.sort()
  return { items }
}

// ---------- ler o histórico ----------

// Primeiro dia que conta para o item: o dia em que foi cadastrado (ou a primeira marcação, se veio antes).
export function sinceOf(item, stats) {
  const first = takenDates(stats, item.id)[0] ?? null
  const created = item.since ?? null
  if (created && first) return created < first ? created : first
  return created ?? first
}

function dateRange(from, to) {
  const out = []
  for (let date = from; date <= to; date = addDays(date, 1)) out.push(date)
  return out
}

// Dias previstos que contam num intervalo até hoje: os de antes de hoje e hoje só se já foi tomado (hoje
// ainda não acabou). Nada antes de `since`.
function countedDays(item, stats, from, to, today) {
  const since = sinceOf(item, stats)
  const start = since && since > from ? since : from
  const end = to < today ? to : today
  if (start > end) return []
  return dateRange(start, end).filter((date) => scheduledOn(item.schedule, date) && (date < today || takenOn(stats, item.id, date)))
}

// Mês do item: calendário (semanas de segunda a domingo), quantos dias tomou, e o % dos dias previstos
// (diário e dias da semana; "quando precisar" não tem previsto, pct null).
export function monthReport(stats, item, month, today) {
  const first = `${month}-01`
  const last = lastDayOfMonth(month)
  const start = weekStart(first)
  const rows = Math.floor(daysBetween(start, weekStart(last)) / 7) + 1
  const since = sinceOf(item, stats)
  const cells = Array.from({ length: rows * 7 }, (_, index) => {
    const date = addDays(start, index)
    return {
      date,
      day: Number(date.slice(8, 10)),
      inMonth: monthKey(date) === month,
      today: date === today,
      future: date > today,
      taken: takenOn(stats, item.id, date),
      scheduled: !isAsNeeded(item) && scheduledOn(item.schedule, date),
      before: Boolean(since && date < since),
    }
  })
  const takenDays = cells.filter((cell) => cell.inMonth && cell.taken).length
  if (isAsNeeded(item)) return { cells, takenDays, due: null, done: null, pct: null }
  const counted = countedDays(item, stats, first, last, today)
  const done = counted.filter((date) => takenOn(stats, item.id, date)).length
  return { cells, takenDays, due: counted.length, done, pct: counted.length ? Math.round((done / counted.length) * 100) : null }
}

// Dias previstos seguidos com o item tomado, até hoje (ou até ontem: hoje ainda está em aberto). Dia fora da
// frequência não quebra nem soma. "Quando precisar": null.
export function streakOf(stats, item, today) {
  if (isAsNeeded(item)) return null
  const since = sinceOf(item, stats)
  const floor = `${windowStartMonth(today)}-01`
  let streak = 0
  for (let date = today; date >= floor && (!since || date >= since); date = addDays(date, -1)) {
    if (!scheduledOn(item.schedule, date)) continue
    if (takenOn(stats, item.id, date)) streak += 1
    else if (date !== today) break
  }
  return streak
}

// Meses que o calendário do item percorre: do primeiro com marcação (ou do cadastro) até o de hoje, no
// máximo 12.
export function monthsOf(stats, item, today) {
  const current = monthKey(today)
  const oldest = windowStartMonth(today)
  const since = sinceOf(item, stats)
  let first = since ? monthKey(since) : current
  if (first < oldest) first = oldest
  if (first > current) first = current
  const months = []
  for (let month = first; month <= current; month = shiftMonth(month, 1)) months.push(month)
  return months
}

// A semana (segunda a domingo) que o personal vê: por item ativo com previsão, os dias tomados contra os
// previstos que já dá para julgar (antes de hoje, e hoje se já tomou); os "quando precisar" só contam as
// vezes. Pausado fica de fora (não se sabe desde quando).
export function weekAdherence(items, stats, today) {
  const week = weekDays(today)
  const active = sortItems(items).filter((item) => item.active)
  const rows = active
    .filter((item) => !isAsNeeded(item))
    .map((item) => {
      const since = sinceOf(item, stats)
      const days = week.map((date) => {
        const taken = takenOn(stats, item.id, date)
        let state = 'off'
        if (date > today) state = scheduledOn(item.schedule, date) ? 'future' : 'off'
        else if (since && date < since) state = 'before'
        else if (scheduledOn(item.schedule, date)) state = taken ? 'taken' : date === today ? 'open' : 'missed'
        else if (taken) state = 'extra'
        return { date, state }
      })
      const counted = countedDays(item, stats, week[0], week[6], today)
      return { item, days, due: counted.length, done: counted.filter((date) => takenOn(stats, item.id, date)).length }
    })
  const due = rows.reduce((sum, row) => sum + row.due, 0)
  const done = rows.reduce((sum, row) => sum + row.done, 0)
  const asNeeded = active.filter(isAsNeeded).map((item) => ({ item, count: week.filter((date) => date <= today && takenOn(stats, item.id, date)).length }))
  return { rows, asNeeded, due, done, pct: due ? Math.round((done / due) * 100) : null }
}
