import { describe, expect, test } from 'vitest'
import {
  MAX_MEAL_ITEMS,
  addItems,
  buildItem,
  buildMeal,
  bySlot,
  copyItems,
  dayKeyOf,
  emptyDay,
  itemsOf,
  mealProblem,
  mealToItems,
  originOf,
  previousDay,
  recentFoods,
  removeItem,
  roomLeft,
  sanitizeItem,
  slotForHour,
  slotIn,
  slotTo,
  updateItem,
  waterDelta,
} from './day.js'
import { sumTotals } from './totals.js'

const FORTALEZA = 'America/Fortaleza'
const ovo = { id: 'seed_ovo_inteiro', name: 'Ovo de galinha inteiro', servingLabel: '1 unidade', servingGrams: 50, kcal: 74, proteinG: 6.3, carbsG: 0.6, fatG: 5, fiberG: 0 }
const arroz = { id: 'seed_arroz_branco', name: 'Arroz branco cozido', servingLabel: '100 g', servingGrams: 100, kcal: 130, proteinG: 2.5, carbsG: 28, fatG: 0.3, fiberG: 0.4 }
const frango = { id: 'seed_frango_peito', name: 'Frango peito grelhado', servingLabel: '100 g', servingGrams: 100, kcal: 165, proteinG: 31, carbsG: 0, fatG: 3.6, fiberG: 0 }

function ids(prefix = 'n') {
  let count = 0
  return () => `${prefix}${++count}`
}

function sampleDay() {
  const makeId = ids('it')
  const items = [
    buildItem(ovo, { servings: 2 }, { slot: 'cafe', source: 'catalogo', now: 1000, makeId }),
    buildItem(arroz, { grams: 150 }, { slot: 'almoco', source: 'texto', now: 2000, makeId }),
    buildItem(frango, { grams: 120 }, { slot: 'almoco', source: 'texto', now: 3000, makeId }),
  ]
  return addItems(emptyDay('2026-10-14'), items)
}

describe('itens do dia', () => {
  test('item novo leva snapshot, porção, refeição e origem', () => {
    const item = buildItem(ovo, { servings: 2 }, { slot: 'cafe', source: 'catalogo', now: 1000, makeId: () => 'x' })
    expect(item).toEqual({
      id: 'x',
      slot: 'cafe',
      foodId: 'seed_ovo_inteiro',
      name: 'Ovo de galinha inteiro',
      brand: null,
      qty: { servings: 2, grams: 100 },
      per: { label: '1 unidade', grams: 50, kcal: 74, proteinG: 6.3, carbsG: 0.6, fatG: 5, fiberG: 0 },
      kcal: 148,
      proteinG: 12.6,
      carbsG: 1.2,
      fatG: 10,
      fiberG: 0,
      source: 'catalogo',
      createdAt: 1000,
    })
  })

  test('refeições na ordem do dia, com o total de cada uma; o total do dia é a soma dos itens', () => {
    const day = sampleDay()
    const slots = bySlot(day.items)
    expect(slots.map((slot) => slot.id)).toEqual(['cafe', 'almoco', 'lanche', 'jantar', 'ceia', 'extra'])
    expect(slots[0].totals.kcal).toBe(148)
    expect(slots[1].items).toHaveLength(2)
    expect(slots[1].totals.kcal).toBe(195 + 198)
    expect(day.totals).toEqual(sumTotals(day.items))
    expect(day.totals.kcal).toBe(slots.reduce((sum, slot) => sum + slot.totals.kcal, 0))
  })

  test('editar quantidade e refeição recalcula o item e o total; remover tira do total', () => {
    const day = sampleDay()
    const rice = day.items[1]
    const edited = updateItem(day, rice.id, { quantity: { grams: 100 }, slot: 'jantar' })
    const changed = edited.items.find((item) => item.id === rice.id)
    expect(changed).toMatchObject({ slot: 'jantar', qty: { servings: 1, grams: 100 }, kcal: 130 })
    expect(edited.totals.kcal).toBe(day.totals.kcal - 195 + 130)
    const removed = removeItem(edited, rice.id)
    expect(removed.items).toHaveLength(2)
    expect(removed.totals).toEqual(sumTotals(removed.items))
  })

  test('limpeza antes de gravar: só as chaves do modelo e números válidos', () => {
    const dirty = { ...sampleDay().items[0], kcal: 'muito', extra: true, slot: 'brunch', source: 'praxis', qty: { servings: -1, grams: 'x' } }
    const clean = sanitizeItem(dirty)
    expect(Object.keys(clean)).toEqual(['id', 'slot', 'foodId', 'name', 'brand', 'qty', 'per', 'kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG', 'source', 'createdAt'])
    expect(clean).toMatchObject({ slot: 'extra', source: 'catalogo', kcal: 0, qty: { servings: 1 } })
  })

  test('item que não é objeto (gravado à mão) não quebra a leitura', () => {
    const day = { items: [null, 'x', [], sampleDay().items[0]] }
    expect(itemsOf(day)).toHaveLength(1)
    expect(bySlot(itemsOf(day))[0].totals.kcal).toBe(148)
  })

  test('limite de 120 itens no dia', () => {
    expect(roomLeft(emptyDay('2026-10-15'))).toBe(120)
    expect(roomLeft(sampleDay())).toBe(117)
  })

  test('água entre 0 e 10 litros', () => {
    expect(waterDelta(500, 250)).toBe(250)
    expect(waterDelta(0, -250)).toBe(0)
    expect(waterDelta(100, -250)).toBe(-100)
    expect(waterDelta(9900, 250)).toBe(100)
  })
})

describe('copiar ontem', () => {
  test('copia todos os itens, cada um na mesma refeição, com ids e horário novos', () => {
    const yesterday = sampleDay()
    const copied = copyItems(yesterday.items, { now: 50_000, makeId: ids('c') })
    expect(copied.map((item) => item.id)).toEqual(['c1', 'c2', 'c3'])
    expect(copied.map((item) => item.slot)).toEqual(['cafe', 'almoco', 'almoco'])
    expect(copied.map((item) => item.createdAt)).toEqual([50_000, 50_001, 50_002])
    expect(sumTotals(copied)).toEqual(yesterday.totals)
    expect(yesterday.items[0].id).toBe('it1')
  })

  test('hoje com itens: soma os de ontem sem mexer nos que já estavam', () => {
    const today = addItems(emptyDay('2026-10-15'), [buildItem(ovo, { servings: 1 }, { slot: 'cafe', source: 'catalogo', now: 9, makeId: () => 'h1' })])
    const next = addItems(today, copyItems(sampleDay().items, { now: 10, makeId: ids('c') }))
    expect(next.items).toHaveLength(4)
    expect(next.totals.kcal).toBe(74 + sampleDay().totals.kcal)
  })
})

describe('refeição salva', () => {
  test('salvar os itens de um card vira modelo com total; lançar devolve itens novos na refeição escolhida', () => {
    const lunch = bySlot(sampleDay().items).find((slot) => slot.id === 'almoco')
    const meal = buildMeal({ name: '  Almoço   de sempre ', slot: 'almoco', items: lunch.items })
    expect(meal.name).toBe('Almoço de sempre')
    expect(meal.totals).toEqual(lunch.totals)
    const items = mealToItems(meal, { slot: 'jantar', now: 70_000, makeId: ids('m') })
    expect(items.map((item) => [item.id, item.slot, item.source])).toEqual([
      ['m1', 'jantar', 'refeicao'],
      ['m2', 'jantar', 'refeicao'],
    ])
    expect(sumTotals(items)).toEqual(meal.totals)
    expect(mealToItems(meal, { now: 1, makeId: ids() }).every((item) => item.slot === 'almoco')).toBe(true)
  })

  test('nome obrigatório e de 1 a 40 alimentos', () => {
    const items = sampleDay().items
    expect(mealProblem({ name: ' ', items })).toMatch(/nome/)
    expect(mealProblem({ name: 'Café', items: [] })).toMatch(/pelo menos 1/)
    expect(mealProblem({ name: 'Café', items: Array.from({ length: MAX_MEAL_ITEMS + 1 }, () => items[0]) })).toMatch(/40/)
    expect(mealProblem({ name: 'Café', items })).toBeNull()
  })
})

describe('recentes', () => {
  test('do mais recente para o mais antigo, sem repetir, com a última quantidade usada', () => {
    const older = sampleDay()
    const newer = addItems(emptyDay('2026-10-15'), [buildItem(ovo, { servings: 3 }, { slot: 'cafe', source: 'catalogo', now: 90_000, makeId: () => 'z' })])
    const recent = recentFoods([newer, older])
    expect(recent.map((entry) => entry.food.name)).toEqual(['Ovo de galinha inteiro', 'Frango peito grelhado', 'Arroz branco cozido'])
    expect(recent[0].qty).toEqual({ servings: 3, grams: 150 })
    expect(recent[1].food.per.kcal).toBe(165)
    expect(recent[1].food.source).toBe('catalogo')
  })

  test('origem do alimento para lançar de novo', () => {
    expect(originOf({ source: 'refeicao', foodId: 'bc-7894900011517' })).toBe('off')
    expect(originOf({ source: 'texto', foodId: 'seed_arroz_branco' })).toBe('catalogo')
    expect(originOf({ source: 'refeicao', foodId: 'abc123' })).toBe('proprio')
    expect(originOf({ source: 'proprio' })).toBe('proprio')
  })
})

describe('datas locais (America/Fortaleza)', () => {
  test('lançado às 23h30 em Fortaleza fica no dia local, não no dia UTC', () => {
    const lateNight = Date.UTC(2026, 9, 16, 2, 30) // 15/10 23:30 em Fortaleza
    expect(dayKeyOf(lateNight, FORTALEZA)).toBe('2026-10-15')
    expect(previousDay(dayKeyOf(lateNight, FORTALEZA))).toBe('2026-10-14')
  })

  test('ontem atravessa mês e ano', () => {
    expect(previousDay('2026-11-01')).toBe('2026-10-31')
    expect(previousDay('2027-01-01')).toBe('2026-12-31')
  })

  test('refeição com a preposição certa', () => {
    expect([slotIn('cafe'), slotIn('ceia'), slotTo('almoco'), slotTo('ceia')]).toEqual(['no Café', 'na Ceia', 'ao Almoço', 'à Ceia'])
  })

  test('refeição provável pela hora local', () => {
    expect([6, 12, 16, 19, 22, 2].map(slotForHour)).toEqual(['cafe', 'almoco', 'lanche', 'jantar', 'ceia', 'ceia'])
  })
})
