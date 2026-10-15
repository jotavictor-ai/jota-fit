import { describe, expect, test } from 'vitest'
import { formatPortion, parseQuantity, perOf, portionUnit, rescaleItem, resolveQuantity, scaleFood, unitOf } from './quantity.js'

// Mesmo alimento dos testes da Praxis (nutrition.quantities.test.mjs).
const arroz = { id: 'arroz', name: 'Arroz de teste', servingLabel: '100 g', servingGrams: 100, kcal: 130, proteinG: 2.5, carbsG: 28, fatG: 0.3, fiberG: 0 }
const ovo = { id: 'seed_ovo_inteiro', name: 'Ovo de galinha inteiro', servingLabel: '1 unidade', servingGrams: 50, kcal: 74, proteinG: 6.3, carbsG: 0.6, fatG: 5, fiberG: 0 }
const prato = { id: 'prato', name: 'Prato feito', servingLabel: '1 prato', servingGrams: null, kcal: 650, proteinG: 30, carbsG: 80, fatG: 20, fiberG: 6 }

describe('porção × gramas (porte da Praxis)', () => {
  test('137 g viram 1,37 porção com kcal e macros coerentes', () => {
    const item = scaleFood(arroz, { grams: 137, servings: 1 })
    expect(item.qty).toEqual({ servings: 1.37, grams: 137 })
    expect(item.kcal).toBe(178)
    expect(item.carbsG).toBe(38.4)
  })

  test('porções guardam também as gramas deduzidas', () => {
    expect(scaleFood(arroz, { servings: 0.25 }).qty).toEqual({ servings: 0.25, grams: 25 })
    expect(scaleFood(ovo, { servings: 2 })).toMatchObject({ qty: { servings: 2, grams: 100 }, kcal: 148, proteinG: 12.6, fatG: 10 })
    expect(scaleFood(ovo).qty).toEqual({ servings: 1, grams: 50 })
  })

  test('editar em porções substitui as gramas antigas (não soma)', () => {
    const item = scaleFood(arroz, { grams: 100 })
    const edited = rescaleItem(item, { servings: 2 })
    expect(edited.qty).toEqual({ servings: 2, grams: 200 })
    expect(edited.kcal).toBe(260)
  })

  test('editar usa a base guardada no item, não o catálogo de hoje', () => {
    const item = { ...scaleFood(arroz, { grams: 100 }), name: arroz.name }
    const changedCatalog = { ...arroz, name: 'Outro arroz', kcal: 900, carbsG: 1, servingGrams: 25 }
    expect(changedCatalog.kcal).toBe(900)
    const edited = rescaleItem(item, { grams: 200 })
    expect(edited.name).toBe('Arroz de teste')
    expect(edited.kcal).toBe(260)
    expect(edited.carbsG).toBe(56)
    expect(edited.qty.servings).toBe(2)
  })

  test('edições pequenas repetidas não acumulam perda de arredondamento', () => {
    const item = scaleFood(arroz, { grams: 137 })
    const tiny = rescaleItem(item, { grams: 0.1 })
    const restored = rescaleItem(tiny, { grams: 137 })
    for (const key of ['kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG']) expect(restored[key]).toBe(item[key])
  })

  test('recusa vazio, zero, negativo, não finito e acima do teto', () => {
    for (const value of ['', ' ', 0, -1, 'ruim', Infinity, NaN, true, 1e100]) {
      expect(() => scaleFood(arroz, { grams: value })).toThrow()
      expect(() => scaleFood(arroz, { servings: value })).toThrow()
    }
  })

  test('alimento sem peso por porção: só porções, gramas recusadas', () => {
    const item = scaleFood(prato, { servings: 0.5 })
    expect(item.qty).toEqual({ servings: 0.5 })
    expect(item.kcal).toBe(325)
    expect(rescaleItem(item, { servings: 1 }).kcal).toBe(650)
    expect(() => scaleFood(prato, { grams: 137 })).toThrow(/peso por porção/)
  })

  test('kcal sem casa decimal, macros com no máximo 1', () => {
    const item = scaleFood(arroz, { grams: 33 })
    expect(Number.isInteger(item.kcal)).toBe(true)
    for (const key of ['proteinG', 'carbsG', 'fatG']) expect(Math.round(item[key] * 10) / 10).toBe(item[key])
  })
})

describe('quantidade digitada', () => {
  test('aceita vírgula e recusa o que não é quantidade', () => {
    expect(parseQuantity('137,5')).toBe(137.5)
    expect(parseQuantity(2)).toBe(2)
    for (const value of ['', ' ', 0, -1, 'ruim', null, undefined, false, 6000]) expect(parseQuantity(value)).toBeNull()
  })

  test('gramas mandam quando vêm junto com porções', () => {
    expect(resolveQuantity(perOf(arroz), { servings: 3, grams: 50 })).toEqual({ servings: 0.5, grams: 50 })
  })

  test('base por porção: sem peso vira null, macros inválidos viram 0', () => {
    expect(perOf({ servingLabel: '1 prato', servingGrams: '', kcal: 'x', proteinG: -2 })).toEqual({
      label: '1 prato',
      grams: null,
      kcal: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
    })
  })
})

describe('porção em texto', () => {
  const show = (food, qty) => formatPortion(scaleFood(food, qty))

  test('porção que é medida mostra o total na unidade', () => {
    expect(show(arroz, { grams: 150 })).toBe('150 g')
    expect(show({ ...arroz, servingLabel: '200 ml', servingGrams: 200 }, { servings: 1.5 })).toBe('300 ml')
  })

  test('porção em unidade vai para o plural e mostra o peso', () => {
    expect(show(ovo, { servings: 2 })).toBe('2 unidades · 100 g')
    expect(show({ ...ovo, servingLabel: '1 fatia (25 g)', servingGrams: 25 }, { servings: 2 })).toBe('2 fatias · 50 g')
    expect(show({ ...ovo, servingLabel: '1 xícara (50 ml)', servingGrams: 50 }, { servings: 1 })).toBe('1 xícara · 50 ml')
    expect(show(prato, { servings: 2 })).toBe('2 pratos')
  })

  test('porção de outro tipo usa "×"', () => {
    expect(show({ ...arroz, servingLabel: '8 peças', servingGrams: 160 }, { servings: 1 })).toBe('8 peças')
    expect(show({ ...arroz, servingLabel: '8 peças', servingGrams: 160 }, { servings: 2 })).toBe('2 × 8 peças · 320 g')
  })

  test('porção contada em unidade: a palavra e o plural', () => {
    expect(portionUnit({ label: '1 fatia (25 g)' })).toEqual({ word: 'fatia', plural: 'fatias' })
    expect(portionUnit({ label: '1 unidade' })).toEqual({ word: 'unidade', plural: 'unidades' })
    expect(portionUnit({ label: '100 g' })).toBeNull()
  })

  test('unidade de medida: ml para bebidas, g no resto', () => {
    expect(unitOf({ label: '200 ml' })).toBe('ml')
    expect(unitOf({ label: '1 xícara (50 ml)' })).toBe('ml')
    expect(unitOf({ label: '100 g' })).toBe('g')
  })
})
