// Alimento próprio (sem Firebase), testado em foods.test.js: o formulário vira o documento de
// users/{uid}/foods com as chaves e os limites de firestore.rules.
import { normalizeBarcode } from './off.js'

export const FOOD_LIMITS = { name: 80, brand: 60, servingLabel: 40, servingGrams: 5000, kcal: 10000, macro: 1000 }

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

// Número do formulário: vírgula ou ponto; vazio = null.
export function parseNumber(value) {
  const text = String(value ?? '').trim().replace(',', '.')
  if (!text) return null
  const number = Number(text)
  return Number.isFinite(number) ? number : NaN
}

const MEASURE = /^\s*([\d.,]+)\s*(g|ml)\s*$/i

// Porção que já é medida ("100 g", "200 ml"): o peso da porção sai dela.
export function gramsFromLabel(label) {
  const match = String(label ?? '').match(MEASURE)
  if (!match) return null
  const grams = Number(match[1].replace(',', '.'))
  return grams > 0 ? grams : null
}

export function ownFoodProblem(form) {
  if (clean(form.name, 200).length < 2) return 'Dê um nome ao alimento.'
  if (!clean(form.servingLabel, 200)) return 'Diga a porção (ex.: 1 unidade, 100 g).'
  const grams = parseNumber(form.servingGrams)
  if (grams != null && !(grams > 0 && grams <= FOOD_LIMITS.servingGrams)) return 'Peso da porção entre 1 e 5.000.'
  const kcal = parseNumber(form.kcal)
  if (kcal == null) return 'Digite as calorias da porção.'
  if (!(kcal >= 0 && kcal <= FOOD_LIMITS.kcal)) return 'Calorias entre 0 e 10.000.'
  for (const [key, label] of [
    ['proteinG', 'Proteína'],
    ['carbsG', 'Carboidrato'],
    ['fatG', 'Gordura'],
    ['fiberG', 'Fibra'],
  ]) {
    const value = parseNumber(form[key])
    if (value != null && !(value >= 0 && value <= FOOD_LIMITS.macro)) return `${label}: entre 0 e 1.000 g.`
  }
  return null
}

const round1 = (value) => Math.round((value ?? 0) * 10) / 10

// Documento do alimento (macros vazios contam 0; kcal é obrigatória).
export function buildOwnFood(form) {
  const label = clean(form.servingLabel, FOOD_LIMITS.servingLabel)
  const grams = parseNumber(form.servingGrams) ?? gramsFromLabel(label)
  return {
    name: clean(form.name, FOOD_LIMITS.name),
    brand: clean(form.brand, FOOD_LIMITS.brand) || null,
    servingLabel: label,
    servingGrams: grams > 0 ? round1(grams) : null,
    kcal: Math.round(parseNumber(form.kcal) ?? 0),
    proteinG: round1(parseNumber(form.proteinG)),
    carbsG: round1(parseNumber(form.carbsG)),
    fatG: round1(parseNumber(form.fatG)),
    fiberG: round1(parseNumber(form.fiberG)),
    barcode: normalizeBarcode(form.barcode),
    favorite: Boolean(form.favorite),
    source: form.source === 'off' ? 'off' : 'proprio',
  }
}

// Formulário a partir de um alimento (editar) ou de um rascunho (código de barras).
export function foodForm(food = {}) {
  const text = (value) => (value == null ? '' : String(value).replace('.', ','))
  return {
    name: food.name ?? '',
    brand: food.brand ?? '',
    servingLabel: food.servingLabel ?? '100 g',
    servingGrams: text(food.servingGrams),
    kcal: text(food.kcal),
    proteinG: text(food.proteinG),
    carbsG: text(food.carbsG),
    fatG: text(food.fatG),
    fiberG: text(food.fiberG),
    barcode: food.barcode ?? null,
    favorite: Boolean(food.favorite),
    source: food.source ?? 'proprio',
  }
}
