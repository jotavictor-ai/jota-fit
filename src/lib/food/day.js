// O dia de alimentação (sem Firebase), testado em day.test.js: refeições, itens, água, copiar ontem,
// refeição salva e recentes. Documento users/{uid}/foodDays/{YYYY-MM-DD} com os itens dentro.
import { normalize } from '../catalog/text.js'
import { newId } from '../program/model.js'
import { addDays, localDateKey, weekStart } from '../training/dates.js'
import { MACROS, rescaleItem, scaleFood } from './quantity.js'
import { sumTotals } from './totals.js'

export const SLOTS = [
  { id: 'cafe', label: 'Café da manhã', short: 'Café' },
  { id: 'almoco', label: 'Almoço', short: 'Almoço' },
  { id: 'lanche', label: 'Lanche', short: 'Lanche' },
  { id: 'jantar', label: 'Jantar', short: 'Jantar' },
  { id: 'ceia', label: 'Ceia', short: 'Ceia' },
  { id: 'extra', label: 'Extra', short: 'Extra' },
]
export const SLOT_IDS = SLOTS.map((slot) => slot.id)
export const SOURCES = ['catalogo', 'proprio', 'off', 'texto', 'refeicao']

// Mesmos tetos de firestore.rules.
export const MAX_DAY_ITEMS = 120
export const MAX_MEAL_ITEMS = 40
export const MEAL_NAME_MAX = 60
export const WATER_MAX_ML = 10000
export const GLASS_ML = 250

export function slotLabel(id, { short = false } = {}) {
  const slot = SLOTS.find((item) => item.id === id)
  return slot ? (short ? slot.short : slot.label) : 'Extra'
}

// "no Café", "na Ceia" / "ao Almoço", "à Ceia" (botões: "Lançar no Café", "Adicionar à Ceia").
export function slotIn(id) {
  return `${id === 'ceia' ? 'na' : 'no'} ${slotLabel(id, { short: true })}`
}

export function slotTo(id) {
  return `${id === 'ceia' ? 'à' : 'ao'} ${slotLabel(id, { short: true })}`
}

export function isSlot(value) {
  return SLOT_IDS.includes(value)
}

// Refeição provável pela hora do aparelho (Fortaleza no caso do João).
export function slotForHour(hour) {
  if (hour < 5) return 'ceia'
  if (hour < 10) return 'cafe'
  if (hour < 15) return 'almoco'
  if (hour < 18) return 'lanche'
  if (hour < 21) return 'jantar'
  return 'ceia'
}

// Dia do registro no fuso do aparelho (nunca UTC: às 21h em Fortaleza já é amanhã em UTC).
// `timeZone` só nos testes.
export function dayKeyOf(at = Date.now(), timeZone) {
  return localDateKey(at, timeZone)
}

export function previousDay(date) {
  return addDays(date, -1)
}

// Faixa de dias do topo da Comida: 3 semanas, da segunda-feira de 2 semanas atrás até domingo.
export const STRIP_WEEKS = 3

export function stripStart(today) {
  return addDays(weekStart(today), -7 * (STRIP_WEEKS - 1))
}

export function emptyDay(date) {
  return { date, items: [], waterMl: 0, totals: sumTotals([]), goalSnapshot: null }
}

// ---------- itens ----------

// Item novo a partir de um alimento (catálogo, próprio, código de barras, texto ou recente).
export function buildItem(food, quantity, { slot, source, now = Date.now(), makeId = () => newId('it') }) {
  const scaled = scaleFood(food, quantity)
  return {
    id: makeId(),
    slot: isSlot(slot) ? slot : 'extra',
    foodId: food.id ?? null,
    name: String(food.name ?? '').trim().slice(0, 80) || 'Alimento',
    brand: food.brand ? String(food.brand).trim().slice(0, 60) : null,
    ...scaled,
    source: SOURCES.includes(source) ? source : 'catalogo',
    createdAt: now,
  }
}

const finite = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0)

// Antes de gravar: só as chaves do modelo, números válidos (a regra não percorre a lista).
export function sanitizeItem(item) {
  const per = { label: String(item.per?.label ?? '1 porção').slice(0, 40), grams: finite(item.per?.grams) || null }
  for (const key of MACROS) per[key] = finite(item.per?.[key])
  const qty = { servings: finite(item.qty?.servings) || 1 }
  if (finite(item.qty?.grams)) qty.grams = finite(item.qty.grams)
  const clean = {
    id: String(item.id),
    slot: isSlot(item.slot) ? item.slot : 'extra',
    foodId: item.foodId ? String(item.foodId) : null,
    name: String(item.name ?? '').slice(0, 80) || 'Alimento',
    brand: item.brand ? String(item.brand).slice(0, 60) : null,
    qty,
    per,
  }
  for (const key of MACROS) clean[key] = finite(item[key])
  clean.source = SOURCES.includes(item.source) ? item.source : 'catalogo'
  clean.createdAt = Number.isFinite(item.createdAt) ? item.createdAt : 0
  return clean
}

// Na ordem em que foram lançados. A regra não percorre a lista: item que não é objeto fica de fora.
export function itemsOf(day) {
  return (day?.items ?? []).filter((item) => item && typeof item === 'object' && !Array.isArray(item)).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
}

// Refeições na ordem do dia, cada uma com os itens e o total.
export function bySlot(items) {
  return SLOTS.map((slot) => {
    const list = items.filter((item) => (isSlot(item.slot) ? item.slot : 'extra') === slot.id)
    return { ...slot, items: list, totals: sumTotals(list) }
  })
}

export function withItems(day, items) {
  return { ...day, items, totals: sumTotals(items) }
}

export function addItems(day, items) {
  return withItems(day, [...(day.items ?? []), ...items])
}

export function removeItem(day, itemId) {
  return withItems(
    day,
    (day.items ?? []).filter((item) => item.id !== itemId),
  )
}

// Trocar quantidade e/ou refeição de um item já lançado.
export function updateItem(day, itemId, { quantity, slot } = {}) {
  return withItems(
    day,
    (day.items ?? []).map((item) => {
      if (item.id !== itemId) return item
      const next = quantity ? rescaleItem(item, quantity) : item
      return isSlot(slot) ? { ...next, slot } : next
    }),
  )
}

export function roomLeft(day) {
  return MAX_DAY_ITEMS - (day?.items?.length ?? 0)
}

// Água: soma ou tira, entre 0 e 10 litros. Devolve a variação que dá para aplicar.
export function waterDelta(current, delta) {
  const next = Math.min(WATER_MAX_ML, Math.max(0, (current ?? 0) + delta))
  return next - (current ?? 0)
}

// ---------- copiar e refeições salvas ----------

// Cópia dos itens (outro dia ou refeição salva): ids novos, horário de agora, mesma porção e macros.
function cloneItems(items, { slot, source, now = Date.now(), makeId = () => newId('it') }) {
  return items.map((item, index) => ({
    ...sanitizeItem(item),
    id: makeId(),
    slot: slot ?? (isSlot(item.slot) ? item.slot : 'extra'),
    source: source ?? (SOURCES.includes(item.source) ? item.source : 'catalogo'),
    createdAt: now + index,
  }))
}

// "Copiar ontem": todos os itens de ontem, cada um na refeição em que estava.
export function copyItems(items, options = {}) {
  return cloneItems(itemsOf({ items }), options)
}

export function cleanMealName(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, MEAL_NAME_MAX)
}

// Refeição salva (modelo) a partir dos itens de um card do dia.
export function buildMeal({ name, slot, items }) {
  const clean = itemsOf({ items }).slice(0, MAX_MEAL_ITEMS).map(sanitizeItem)
  return { name: cleanMealName(name), slot: isSlot(slot) ? slot : 'extra', items: clean, totals: sumTotals(clean) }
}

export function mealProblem({ name, items }) {
  if (!cleanMealName(name)) return 'Dê um nome à refeição.'
  if (!items?.length) return 'A refeição precisa de pelo menos 1 alimento.'
  if (items.length > MAX_MEAL_ITEMS) return `Uma refeição salva tem no máximo ${MAX_MEAL_ITEMS} alimentos.`
  return null
}

// Lançar a refeição salva: os itens vão para a refeição escolhida, marcados como "refeição".
export function mealToItems(meal, { slot, now, makeId } = {}) {
  return cloneItems(meal.items ?? [], { slot: isSlot(slot) ? slot : meal.slot, source: 'refeicao', now, makeId })
}

// ---------- recentes ----------

const keyOf = (item) => item.foodId || `nome:${normalize(item.name)}`

// De onde veio o alimento (o item lançado por texto ou refeição salva guarda só o id).
export function originOf(item) {
  if (['catalogo', 'proprio', 'off'].includes(item.source)) return item.source
  if (item.foodId?.startsWith('bc-')) return 'off'
  if (item.foodId?.startsWith('seed_')) return 'catalogo'
  return 'proprio'
}

// Alimentos lançados nos últimos dias, do mais recente para o mais antigo, sem repetir.
// Cada um volta com a última quantidade usada (2 toques para lançar de novo).
export function recentFoods(days, { limit = 20 } = {}) {
  const items = days.flatMap((day) => day?.items ?? []).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
  const seen = new Set()
  const recent = []
  for (const item of items) {
    const key = keyOf(item)
    if (seen.has(key) || !item.per) continue
    seen.add(key)
    recent.push({
      key,
      food: { id: item.foodId ?? null, name: item.name, brand: item.brand ?? null, per: item.per, source: originOf(item) },
      qty: item.qty,
      slot: item.slot,
    })
    if (recent.length >= limit) break
  }
  return recent
}
