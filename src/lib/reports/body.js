// Peso no período (sem Firebase), testado em body.test.js. Lê só stats/body (os últimos 90 registros,
// o primeiro de todos, a tendência e o ritmo semanal), como a tela /peso.
import { inPeriod } from './training.js'

const round1 = (value) => Math.round(value * 10) / 10

// Registros do período e a variação: do último registro antes do período (ou o primeiro dentro dele) até o
// último. Geral: desde o primeiro peso de todos. `chart`: o que o gráfico desenha (com o ponto de partida).
export function weightReport(stats, period, today) {
  const recent = (stats?.recent ?? []).filter((entry) => entry.date <= today)
  const inside = recent.filter((entry) => inPeriod(entry.date, period))
  const last = inside.at(-1) ?? null
  let base = null
  if (period.id === 'geral') base = stats?.first ?? inside[0] ?? null
  else base = recent.filter((entry) => entry.date < period.from).at(-1) ?? (inside.length > 1 ? inside[0] : null)
  if (base && last && base.date === last.date) base = null
  const chart = base && !inside.some((entry) => entry.date === base.date) && period.id !== 'geral' ? [base, ...inside] : inside
  return {
    entries: inside,
    chart,
    last,
    base,
    delta: base && last ? round1(last.weightKg - base.weightKg) : null,
  }
}
