import { describe, expect, test } from 'vitest'
import { buildOwnFood, foodForm, gramsFromLabel, ownFoodProblem } from './foods.js'

const form = { name: ' Pão de queijo  da padaria ', brand: '', servingLabel: '1 unidade', servingGrams: '40', kcal: '130,4', proteinG: '3', carbsG: '14', fatG: '7', fiberG: '' }

describe('alimento próprio', () => {
  test('formulário vira o documento das regras: chaves, números com 1 casa, vazio conta 0', () => {
    expect(buildOwnFood(form)).toEqual({
      name: 'Pão de queijo da padaria',
      brand: null,
      servingLabel: '1 unidade',
      servingGrams: 40,
      kcal: 130,
      proteinG: 3,
      carbsG: 14,
      fatG: 7,
      fiberG: 0,
      barcode: null,
      favorite: false,
      source: 'proprio',
    })
  })

  test('porção em medida dá o peso; código de barras só com dígitos', () => {
    expect(gramsFromLabel('200 ml')).toBe(200)
    expect(gramsFromLabel('1 fatia')).toBeNull()
    expect(buildOwnFood({ ...form, servingLabel: '100 g', servingGrams: '', barcode: '789 1000-100103' })).toMatchObject({ servingGrams: 100, barcode: '7891000100103' })
  })

  test('validação: nome, porção, calorias e faixas', () => {
    expect(ownFoodProblem(form)).toBeNull()
    expect(ownFoodProblem({ ...form, name: 'a' })).toMatch(/nome/)
    expect(ownFoodProblem({ ...form, servingLabel: ' ' })).toMatch(/porção/)
    expect(ownFoodProblem({ ...form, kcal: '' })).toMatch(/calorias/)
    expect(ownFoodProblem({ ...form, kcal: 'muito' })).toMatch(/Calorias/)
    expect(ownFoodProblem({ ...form, proteinG: '-1' })).toMatch(/Proteína/)
    expect(ownFoodProblem({ ...form, servingGrams: '0' })).toMatch(/Peso/)
  })

  test('editar: o documento volta para o formulário com vírgula', () => {
    expect(foodForm({ name: 'Granola', servingLabel: '30 g', servingGrams: 30, kcal: 140, proteinG: 3.5, favorite: true })).toMatchObject({ kcal: '140', proteinG: '3,5', servingGrams: '30', favorite: true, carbsG: '' })
  })
})
