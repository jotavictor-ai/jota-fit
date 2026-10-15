import { describe, expect, test } from 'vitest'
import { scaleFood } from './quantity.js'
import { goalOf, progress, sumTotals } from './totals.js'

const ovo = { servingLabel: '1 unidade', servingGrams: 50, kcal: 74, proteinG: 6.3, carbsG: 0.6, fatG: 5, fiberG: 0 }
const arroz = { servingLabel: '100 g', servingGrams: 100, kcal: 130, proteinG: 2.5, carbsG: 28, fatG: 0.3, fiberG: 0.4 }
const feijao = { servingLabel: '100 g', servingGrams: 100, kcal: 76, proteinG: 4.8, carbsG: 13.6, fatG: 0.5, fiberG: 8.5 }

describe('totais do dia (porte de sumTotals)', () => {
  test('soma kcal inteiras e macros com 1 casa', () => {
    const items = [scaleFood(ovo, { servings: 2 }), scaleFood(arroz, { grams: 137 }), scaleFood(feijao, { grams: 80 })]
    expect(sumTotals(items)).toEqual({ kcal: 387, proteinG: 19.8, carbsG: 50.5, fatG: 10.8, fiberG: 7.3 })
  })

  test('o total do dia é exatamente a soma dos itens, item a item', () => {
    const items = Array.from({ length: 37 }, (_, index) => scaleFood(index % 2 ? arroz : feijao, { grams: 10 + index * 7 }))
    const totals = sumTotals(items)
    for (const key of ['proteinG', 'carbsG', 'fatG', 'fiberG']) {
      const expected = Math.round(items.reduce((sum, item) => sum + item[key], 0) * 10) / 10
      expect(totals[key]).toBe(expected)
    }
    expect(totals.kcal).toBe(items.reduce((sum, item) => sum + item.kcal, 0))
  })

  test('lista vazia, item sem número e valor negativo não somam', () => {
    expect(sumTotals()).toEqual({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 })
    expect(sumTotals([{ kcal: '100' }, { kcal: -50, proteinG: null }, { kcal: 20 }])).toMatchObject({ kcal: 120, proteinG: 0 })
  })
})

describe('meta e progresso', () => {
  test('meta do perfil vira a meta do dia; sem kcal não há meta', () => {
    const profile = { targetKcal: 2400, targetProteinG: 150, targetCarbsG: 280, targetFatG: 70, targetFiberG: 30, targetWaterMl: 2500 }
    expect(goalOf(profile)).toEqual({ kcal: 2400, proteinG: 150, carbsG: 280, fatG: 70, fiberG: 30, waterMl: 2500 })
    expect(goalOf(null)).toBeNull()
    expect(goalOf({ targetKcal: 0 })).toBeNull()
  })

  test('anel só com meta: fração limitada a 1, o que falta e o que passou', () => {
    expect(progress(1200, 2400)).toEqual({ value: 1200, target: 2400, ratio: 0.5, left: 1200, over: 0 })
    expect(progress(2600, 2400)).toMatchObject({ ratio: 1, left: 0, over: 200 })
    expect(progress(500, null)).toEqual({ value: 500, target: null, ratio: null, left: null, over: 0 })
  })
})
