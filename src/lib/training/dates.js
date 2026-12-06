// Datas do treino como 'YYYY-MM-DD' no fuso do aparelho (America/Fortaleza no caso do João).
// Nunca `toISOString().slice(0, 10)`: às 21h em Fortaleza já é o dia seguinte em UTC.
// A aritmética de calendário usa meio-dia UTC como âncora (sem fuso nem horário de verão no meio).

const DAY_MS = 86_400_000

const formatters = new Map()

function dateParts(timeZone) {
  if (!formatters.has(timeZone)) {
    formatters.set(timeZone, new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }))
  }
  return formatters.get(timeZone)
}

const pad = (value) => String(value).padStart(2, '0')

// Data local do instante (ms ou Date). `timeZone` só nos testes; no app vale o fuso do aparelho.
export function localDateKey(at = Date.now(), timeZone) {
  const date = new Date(at)
  if (timeZone === undefined) {
    if (Number.isNaN(date.getTime())) throw new RangeError('Data inválida')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  }
  const parts = dateParts(timeZone).formatToParts(date)
  const value = (type) => parts.find((part) => part.type === type).value
  return `${value('year')}-${value('month')}-${value('day')}`
}

export function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return fromNoon(toNoon(value)) === value
}

function toNoon(key) {
  const [year, month, day] = key.split('-').map(Number)
  return Date.UTC(year, month - 1, day, 12)
}

function fromNoon(ms) {
  const date = new Date(ms)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

export function addDays(key, days) {
  return fromNoon(toNoon(key) + days * DAY_MS)
}

export function daysBetween(from, to) {
  return Math.round((toNoon(to) - toNoon(from)) / DAY_MS)
}

// 0 = segunda ... 6 = domingo
export function weekdayIndex(key) {
  return (new Date(toNoon(key)).getUTCDay() + 6) % 7
}

export function weekStart(key) {
  return addDays(key, -weekdayIndex(key))
}

// Segunda a domingo da semana da data.
export function weekDays(key) {
  const start = weekStart(key)
  return Array.from({ length: 7 }, (_, index) => addDays(start, index))
}

// Semana ISO 8601 ('2026-W42'): a semana pertence ao ano da sua quinta-feira.
export function isoWeekKey(key) {
  const thursday = addDays(key, 3 - weekdayIndex(key))
  const year = Number(thursday.slice(0, 4))
  const firstMonday = weekStart(`${year}-01-04`)
  const week = Math.floor(daysBetween(firstMonday, thursday) / 7) + 1
  return `${year}-W${pad(week)}`
}

export function monthKey(key) {
  return key.slice(0, 7)
}

// Dias do mês 'YYYY-MM' (28 a 31).
export function daysInMonth(month) {
  const [year, index] = month.split('-').map(Number)
  return new Date(Date.UTC(year, index, 0, 12)).getUTCDate()
}

export function lastDayOfMonth(month) {
  return `${month}-${pad(daysInMonth(month))}`
}

// 'YYYY-MM' somado de `count` meses (negativo volta).
export function shiftMonth(month, count) {
  const [year, index] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, index - 1 + count, 1, 12))
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`
}

// ---------- texto (pt-BR) ----------

const noonDate = (key) => new Date(toNoon(key))

const SHORT = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
const LONG = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
const DAY_MONTH = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'short' })
const MONTH = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' })
const WEEKDAY = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'short' })

const clean = (text) => text.replace(/\./g, '')

// "qua, 15 de out"
export function formatShortDate(key) {
  return clean(SHORT.format(noonDate(key)))
}

// "quarta-feira, 15 de outubro"
export function formatLongDate(key) {
  return LONG.format(noonDate(key))
}

// "15 de out"
export function formatDayMonth(key) {
  return clean(DAY_MONTH.format(noonDate(key)))
}

// "seg", "ter"...
export function formatWeekday(key) {
  return clean(WEEKDAY.format(noonDate(key)))
}

// "Outubro de 2026"
export function formatMonth(month) {
  const text = MONTH.format(noonDate(`${month}-01`))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// "hoje", "ontem", "anteontem" ou "qua, 15 de out"
export function relativeDay(key, today) {
  const diff = daysBetween(key, today)
  if (diff === 0) return 'hoje'
  if (diff === 1) return 'ontem'
  if (diff === 2) return 'anteontem'
  return formatShortDate(key)
}

// Curto, para caber numa linha: "hoje", "ontem", "anteontem" ou "8 de out".
export function shortDay(key, today) {
  return daysBetween(key, today) <= 2 ? relativeDay(key, today) : formatDayMonth(key)
}
