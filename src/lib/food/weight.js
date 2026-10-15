// Peso corporal (sem Firebase), testado em weight.test.js. Um registro por dia em users/{uid}/weights;
// o resumo users/{uid}/stats/body (o gráfico lê só ele) vai no mesmo batch.
// Tendência = média móvel de 7 dias (a oscilação do dia não assusta). Ritmo semanal = inclinação da
// reta dos últimos 28 dias, só com pelo menos uma semana de registros.
import { daysBetween } from '../training/dates.js'

export const RECENT_MAX = 90
export const WEIGHT_LIMITS = [20, 400]
export const TREND_DAYS = 7
export const RATE_WINDOW_DAYS = 28
export const NOTE_MAX = 140

const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places

export function cleanWeight(value) {
  const number = Number(String(value ?? '').replace(',', '.'))
  if (!Number.isFinite(number) || number < WEIGHT_LIMITS[0] || number > WEIGHT_LIMITS[1]) return null
  return round(number, 1)
}

const point = (entry) => ({ date: entry.date, weightKg: round(entry.weightKg, 1) })
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)

// Média dos registros dos 7 dias que terminam em `endDate` (inclusive).
export function movingAverage(entries, endDate, days = TREND_DAYS) {
  const window = entries.filter((entry) => entry.date <= endDate && daysBetween(entry.date, endDate) < days)
  if (!window.length) return null
  return window.reduce((sum, entry) => sum + entry.weightKg, 0) / window.length
}

// Linha de tendência do gráfico: a média móvel em cada registro.
export function trendSeries(entries) {
  const sorted = [...entries].sort(byDate)
  return sorted.map((entry) => ({ date: entry.date, weightKg: round(movingAverage(sorted, entry.date), 2) }))
}

// kg por semana (negativo = perdendo). Null com menos de 2 registros ou menos de 7 dias de intervalo.
export function weeklyRate(entries, windowDays = RATE_WINDOW_DAYS) {
  if (entries.length < 2) return null
  const sorted = [...entries].sort(byDate)
  const end = sorted.at(-1).date
  const window = sorted.filter((entry) => daysBetween(entry.date, end) < windowDays)
  if (window.length < 2 || daysBetween(window[0].date, end) < 7) return null
  const xs = window.map((entry) => daysBetween(window[0].date, entry.date))
  const ys = window.map((entry) => entry.weightKg)
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length
  let num = 0
  let den = 0
  xs.forEach((x, index) => {
    num += (x - meanX) * (ys[index] - meanY)
    den += (x - meanX) ** 2
  })
  if (!den) return null
  return round((num / den) * 7, 2)
}

// Mesma faixa de firestore.rules: um peso digitado errado (28,2 no lugar de 82) não trava as gravações.
export const RATE_LIMIT_KG = 20

function summarize(recent, first) {
  const sorted = [...recent].sort(byDate).slice(-RECENT_MAX)
  const last = sorted.at(-1) ?? null
  const rate = weeklyRate(sorted)
  return {
    last: last ? point(last) : null,
    first: first ? point(first) : sorted[0] ? point(sorted[0]) : null,
    recent: sorted.map(point),
    trendKg: last ? round(movingAverage(sorted, last.date), 2) : null,
    weeklyRateKg: rate == null ? null : Math.max(-RATE_LIMIT_KG, Math.min(RATE_LIMIT_KG, rate)),
  }
}

// Diferença grande para o último registro (provável erro de digitação): a folha pede para conferir.
export function suspiciousJump(lastKg, weightKg) {
  return lastKg != null && weightKg != null && Math.abs(weightKg - lastKg) >= 5
}

export function emptyBodyStats() {
  return { last: null, first: null, recent: [], trendKg: null, weeklyRateKg: null }
}

// Registrar (ou corrigir) o peso de um dia.
export function applyWeight(stats, entry) {
  const prev = stats ?? emptyBodyStats()
  const recent = [...(prev.recent ?? []).filter((item) => item.date !== entry.date), point(entry)]
  let first = prev.first
  if (!first || entry.date <= first.date) first = entry
  return summarize(recent, first)
}

// Excluir o peso de um dia. Se era o primeiro e o resumo não tinha todos os registros (90 cheios),
// quem chama passa o próximo mais antigo (`nextFirst`, lido do servidor).
export function removeWeight(stats, date, { nextFirst = null } = {}) {
  const prev = stats ?? emptyBodyStats()
  const recent = (prev.recent ?? []).filter((item) => item.date !== date)
  let first = prev.first
  if (first?.date === date) first = nextFirst ?? recent.slice().sort(byDate)[0] ?? null
  return summarize(recent, first)
}

// O resumo tinha todos os registros? (com 90 cheios, pode haver peso mais antigo fora dele)
export function needsOlderFirst(stats, date) {
  return stats?.first?.date === date && (stats?.recent?.length ?? 0) >= RECENT_MAX
}

const KG = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// "82,4"
export function formatKgValue(kg) {
  return KG.format(kg)
}

// "−0,4 kg/semana", "+0,2 kg/semana", "estável"
export function formatRate(rate) {
  if (rate == null) return null
  if (Math.abs(rate) < 0.05) return 'estável'
  return `${rate > 0 ? '+' : '−'}${KG.format(Math.abs(rate))} kg/semana`
}

// Diferença desde o início ("−2,6 kg") e quanto falta para o desejado.
export function formatDelta(kg) {
  if (kg == null) return null
  if (Math.abs(kg) < 0.05) return '0,0 kg'
  return `${kg > 0 ? '+' : '−'}${KG.format(Math.abs(kg))} kg`
}
