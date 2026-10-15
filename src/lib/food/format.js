// Números da alimentação em pt-BR (sem Firebase), testados em format.test.js.
// kcal sem casa decimal; gramas com no máximo 1 casa; água em ml.
const INTEGER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const ONE = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

// "1.240"
export function formatKcal(kcal) {
  return INTEGER.format(Math.round(kcal ?? 0))
}

// "12,6" (sem o "g": a unidade fica menor ao lado do número)
export function formatGrams(grams) {
  return ONE.format(Math.round((grams ?? 0) * 10) / 10)
}

// "1.250"
export function formatMl(ml) {
  return INTEGER.format(Math.round(ml ?? 0))
}

// "1,25 L" a partir de 1 litro; abaixo, "750 ml".
export function formatWater(ml) {
  const value = Math.round(ml ?? 0)
  if (value >= 1000) return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value / 1000)} L`
  return `${INTEGER.format(value)} ml`
}

// Linha curta dos macros: "P 12,6 · C 1,2 · G 10 g"
export function macroLine({ proteinG, carbsG, fatG }) {
  return `P ${formatGrams(proteinG)} · C ${formatGrams(carbsG)} · G ${formatGrams(fatG)} g`
}
