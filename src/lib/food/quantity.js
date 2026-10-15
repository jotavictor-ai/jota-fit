// Porção e quantidade (sem Firebase), testado em quantity.test.js. Porte de nutritionQuantities.js e
// scaleFoodToSnapshot da Praxis. Cada item do dia guarda a base por porção (`per`): editar a quantidade
// recalcula a partir dela, sem depender do catálogo de hoje e sem acumular arredondamento.

export const MACROS = ['kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG']

// Teto de digitação: 100 porções ou 5 kg/l num item só.
export const MAX_SERVINGS = 100
export const MAX_GRAMS = 5000

export function round1(value) {
  return Math.round(value * 10) / 10
}

function invalid(message) {
  const error = new Error(message)
  error.code = 'invalid-argument'
  return error
}

// Número digitado ("137,5", 2) ou null se vazio, zero, negativo, não finito ou acima do teto.
export function parseQuantity(value, max = MAX_GRAMS) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const text = String(value).trim().replace(',', '.')
  const amount = text === '' ? NaN : Number(text)
  return Number.isFinite(amount) && amount > 0 && amount <= max ? amount : null
}

// Base por porção de um alimento (catálogo, próprio ou do código de barras).
export function perOf(food) {
  const grams = Number(food.servingGrams)
  const per = {
    label: String(food.servingLabel || '1 porção').trim().slice(0, 40),
    grams: Number.isFinite(grams) && grams > 0 ? grams : null,
  }
  for (const key of MACROS) {
    const value = Number(food[key])
    per[key] = Number.isFinite(value) && value > 0 ? value : 0
  }
  return per
}

// Uma quantidade manda: gramas, se vierem; senão porções (1 por padrão).
export function resolveQuantity(per, { servings, grams } = {}) {
  if (grams != null) {
    const amount = parseQuantity(grams, MAX_GRAMS)
    if (amount == null) throw invalid('Quantidade em gramas fora do intervalo.')
    if (!per.grams) throw invalid('Este alimento não tem peso por porção. Informe porções.')
    return { servings: amount / per.grams, grams: amount }
  }
  const amount = servings == null ? 1 : parseQuantity(servings, MAX_SERVINGS)
  if (amount == null) throw invalid('Quantidade de porções fora do intervalo.')
  return { servings: amount, grams: per.grams ? amount * per.grams : null }
}

// kcal inteiras; macros com 1 casa.
export function scaleMacros(per, servings) {
  const result = {}
  for (const key of MACROS) {
    const value = (per[key] ?? 0) * servings
    result[key] = key === 'kcal' ? Math.round(value) : round1(value)
  }
  return result
}

// Quantidade como fica gravada: porções sempre; gramas só quando o alimento tem peso por porção.
export function storedQty({ servings, grams }) {
  return grams != null ? { servings, grams: round1(grams) } : { servings }
}

// Snapshot do alimento na quantidade escolhida (o que vai para o item do dia).
export function scaleFood(food, quantity = {}) {
  const per = food.per ?? perOf(food)
  const resolved = resolveQuantity(per, quantity)
  return { per, qty: storedQty(resolved), ...scaleMacros(per, resolved.servings) }
}

// Nova quantidade num item já lançado: sempre a partir da base guardada nele.
export function rescaleItem(item, quantity) {
  const resolved = resolveQuantity(item.per, quantity)
  return { ...item, qty: storedQty(resolved), ...scaleMacros(item.per, resolved.servings) }
}

// 'ml' quando a porção é medida em mililitros (bebidas); senão 'g'.
export function unitOf(per) {
  return /\bml\b/i.test(per?.label ?? '') ? 'ml' : 'g'
}

// Porção que é só medida ("100 g", "200 ml", "30 g"): o item mostra o total na mesma unidade.
const MEASURE = /^\s*[\d.,]+\s*(g|ml)\s*$/i
// "1 unidade (50 g)", "1 fatia (25 g)", "1 colher sopa (13 g)": a palavra vai para o plural.
const UNIT_LABEL = /^\s*1\s+([a-zà-ú]+)(.*)$/i

const PLURALS = { pão: 'pães', colher: 'colheres', xícara: 'xícaras', porção: 'porções', copo: 'copos', unidade: 'unidades' }
const NUMBER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const ONE = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

function pluralize(word, count) {
  if (count <= 1) return word
  const lower = word.toLowerCase()
  if (PLURALS[lower]) return PLURALS[lower]
  if (/[aeiouáéíóú]$/i.test(word)) return `${word}s`
  if (/r$/i.test(word)) return `${word}es`
  return word
}

// Porção contada em unidade ("1 unidade", "1 fatia (25 g)"): { word: 'fatia', plural: 'fatias' }; senão null.
export function portionUnit(per) {
  const match = per?.label?.match(UNIT_LABEL)
  return match ? { word: match[1], plural: pluralize(match[1], 2) } : null
}

// "2 unidades · 100 g", "150 g", "300 ml", "1,5 × 8 peças", "1 prato".
export function formatPortion({ qty, per }) {
  const servings = qty?.servings ?? 1
  const measure = per?.label?.match(MEASURE)
  if (measure && qty?.grams != null) return `${ONE.format(qty.grams)} ${measure[1].toLowerCase()}`
  const unit = per?.label?.match(UNIT_LABEL)
  const weight = qty?.grams != null ? ` · ${ONE.format(qty.grams)} ${unitOf(per)}` : ''
  if (unit) {
    const rest = unit[2].replace(/\s*\([^)]*\)\s*/g, ' ').trim()
    return `${NUMBER.format(servings)} ${pluralize(unit[1], servings)}${rest ? ` ${rest}` : ''}${weight}`
  }
  if (servings === 1) return per?.label ?? '1 porção'
  return `${NUMBER.format(servings)} × ${per?.label ?? 'porção'}${weight}`
}
