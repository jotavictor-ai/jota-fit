// Números dos relatórios em pt-BR.
const ONE = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const INTEGER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })

// "1 h 05 min" → ["1 h 05", "min"]; "8.240 kg" → ["8.240", "kg"]; "–" fica sozinho.
export function splitUnit(text) {
  if (!text || text === '–') return ['–', '']
  const match = text.match(/^(.*\S)\s+([a-z]+)$/)
  return match ? [match[1], match[2]] : [text, '']
}

// Séries por músculo (secundário conta meia): "12", "7,5".
export function formatSets(value) {
  return ONE.format(value ?? 0)
}

export function formatInt(value) {
  return INTEGER.format(Math.round(value ?? 0))
}

// Data curta para o eixo dos gráficos: "29/9".
export function shortDate(date) {
  return `${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}`
}
