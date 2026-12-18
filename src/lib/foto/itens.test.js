import { describe, expect, test } from 'vitest'
import { sanitizeItem } from '@/lib/food/day.js'
import { FOTO_FOOD_SOURCE } from './config.js'
import {
  criarRascunhoItem,
  rascunhoParaFoodItem,
  recalcularPorGramas,
  totaisRascunhos,
  validarRascunhoItem,
} from './itens.js'

describe('itens editáveis da foto -> buildItem', () => {
  test('recalcula macros proporcionalmente ao mudar gramas sem acumular erro', () => {
    const item = criarRascunhoItem({
      nome: 'Arroz branco cozido',
      gramas: 100,
      kcal: 128,
      proteina: 2.5,
      carboidrato: 28.1,
      gordura: 0.2,
      confianca: 'alta',
    })
    const dobrado = recalcularPorGramas(item, 200)
    expect(dobrado.gramas).toBe(200)
    expect(dobrado.kcal).toBe(256)
    expect(dobrado.proteina).toBe(5)
    expect(dobrado.carboidrato).toBe(56.2)
    expect(dobrado.gordura).toBe(0.4)

    const voltou = recalcularPorGramas(dobrado, 100)
    expect(voltou.kcal).toBe(128)
    expect(voltou.carboidrato).toBe(28.1)
  })

  test('converte rascunho em item do dia via buildItem usando FOTO_FOOD_SOURCE', () => {
    const rascunho = criarRascunhoItem({
      nome: 'Peito de frango grelhado',
      gramas: 140,
      kcal: 223,
      proteina: 44.8,
      carboidrato: 0,
      gordura: 3.5,
      confianca: 'alta',
    })
    const foodItem = rascunhoParaFoodItem(rascunho, {
      slot: 'almoco',
      now: 1766000000000,
      makeId: () => 'ft_1',
    })
    expect(foodItem.id).toBe('ft_1')
    expect(foodItem.slot).toBe('almoco')
    expect(foodItem.source).toBe(FOTO_FOOD_SOURCE)
    expect(foodItem.qty).toEqual({ servings: 1, grams: 140 })
    expect(foodItem.per.label).toBe('140 g')
    expect(foodItem.per.grams).toBe(140)
    expect(foodItem.kcal).toBe(223)
    expect(foodItem.proteinG).toBe(44.8)
    expect(foodItem.fatG).toBe(3.5)

    // Passa por sanitizeItem sem perder nada.
    expect(sanitizeItem(foodItem)).toEqual(foodItem)
  })

  test('valida campos e soma totais dos rascunhos', () => {
    expect(validarRascunhoItem({ nome: '', gramas: 100, kcal: 100, proteina: 5, carboidrato: 10, gordura: 2 })).toMatch(/nome/i)
    expect(validarRascunhoItem({ nome: 'Banana', gramas: 0, kcal: 89, proteina: 1, carboidrato: 23, gordura: 0 })).toMatch(/Gramas/)
    expect(validarRascunhoItem({ nome: 'Banana', gramas: 100, kcal: 89, proteina: 1.1, carboidrato: 22.8, gordura: 0.3 })).toBeNull()

    expect(
      totaisRascunhos([
        { kcal: 192, proteina: 3.8, carboidrato: 42.2, gordura: 0.4 },
        { kcal: 223, proteina: 44.8, carboidrato: 0, gordura: 3.5 },
      ]),
    ).toEqual({ kcal: 415, proteinG: 48.6, carbsG: 42.2, fatG: 3.9, fiberG: 0 })
  })
})
