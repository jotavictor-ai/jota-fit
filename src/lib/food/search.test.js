import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { FOOD_ALIASES } from './aliases.js'
import { buildFoodCatalog } from './catalog-build.js'
import { buildFoodIndex, mergeFoods, searchFoods, singular } from './search.js'

const { items } = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../public/catalog/foods.v1.json'), 'utf8'))
const index = buildFoodIndex(mergeFoods(items))
const names = (query) => searchFoods(index, query).map((item) => item.name)

describe('catálogo de alimentos (foods.v1.json)', () => {
  test('todos os itens do seed BR, com porção, macros e apelidos', () => {
    expect(items.length).toBeGreaterThanOrEqual(60)
    for (const item of items) {
      expect(item.id).toMatch(/^seed_/)
      expect(item.servingLabel.length).toBeGreaterThan(0)
      for (const key of ['kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG']) expect(item[key]).toBeGreaterThanOrEqual(0)
    }
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length)
  })

  test('todo apelido aponta para um alimento que existe', () => {
    const ids = new Set(items.map((item) => item.id))
    for (const id of Object.keys(FOOD_ALIASES)) expect(ids.has(id)).toBe(true)
  })

  test('build: snake_case da Praxis vira o formato do app; repetido e sem nome ficam de fora', () => {
    const { items: built, report } = buildFoodCatalog(
      [
        { id: 'seed_x', name: '  Pão  francês ', serving_label: '1 unidade (50 g)', serving_grams: 50, kcal: 150.4, protein_g: 4.5, carbs_g: 29, fat_g: 1.5 },
        { id: 'seed_x', name: 'Repetido' },
        { id: 'seed_y', name: '' },
      ],
      { aliases: { seed_x: ['pão'] } },
    )
    expect(built).toEqual([
      { id: 'seed_x', name: 'Pão francês', servingLabel: '1 unidade (50 g)', servingGrams: 50, kcal: 150, proteinG: 4.5, carbsG: 29, fatG: 1.5, fiberG: 0, aliases: ['pão'] },
    ])
    expect(report.skipped).toEqual(['seed_x', 'seed_y'])
  })
})

describe('busca com acento, apelido e plural', () => {
  test('apelidos curtos: "frango" acha Frango peito grelhado, "pão" acha Pão francês', () => {
    expect(names('frango')[0]).toBe('Frango peito grelhado')
    expect(names('pão')[0]).toBe('Pão francês')
    expect(names('pao')[0]).toBe('Pão francês')
    expect(names('arroz')[0]).toBe('Arroz branco cozido')
    expect(names('macaxeira')[0]).toBe('Mandioca cozida')
    expect(names('carne')[0]).toBe('Carne patinho grelhada')
  })

  test('sem acento e sem caixa; mais de uma palavra em qualquer ordem', () => {
    expect(names('FEIJAO')[0]).toBe('Feijão carioca cozido')
    expect(names('batata doce')[0]).toBe('Batata-doce cozida')
    expect(names('integral arroz')[0]).toBe('Arroz integral cozido')
    expect(names('frango')).toContain('Frango coxa sem pele assada')
  })

  test('plural: apelido ou singular', () => {
    expect(names('ovos')[0]).toBe('Ovo de galinha inteiro')
    expect(names('pães')[0]).toBe('Pão francês')
    expect(names('abacates')[0]).toBe('Abacate')
    expect(singular('limoes tomates mares')).toBe('limao tomate mar')
  })

  test('nada encontrado e busca vazia devolvem lista vazia', () => {
    expect(names('xyzw')).toEqual([])
    expect(names('   ')).toEqual([])
  })
})

describe('catálogo + alimentos da pessoa', () => {
  const own = [
    { id: 'f1', name: 'Pão de queijo da padaria', servingLabel: '1 unidade', servingGrams: 40, kcal: 130, source: 'proprio', favorite: false },
    { id: 'bc-7894900011517', name: 'Refrigerante Coca-Cola 2Lt', brand: 'Coca-Cola', servingLabel: '200 ml', servingGrams: 200, kcal: 85, source: 'off', favorite: true },
    { id: 'seed_banana', name: 'Banana prata', source: 'catalogo', favorite: true },
  ]
  const merged = mergeFoods(items, own)
  const mineIndex = buildFoodIndex(merged)
  const find = (query) => searchFoods(mineIndex, query).map((item) => item.name)

  test('próprio aparece na busca, depois do apelido exato do catálogo', () => {
    expect(find('pão').slice(0, 2)).toEqual(['Pão francês', 'Pão de queijo da padaria'])
  })

  test('marca acha o produto do código de barras', () => {
    expect(find('coca')[0]).toBe('Refrigerante Coca-Cola 2Lt')
    expect(find('refrigerante')[0]).toBe('Refrigerante comum')
  })

  test('favorito do catálogo marca o item, sem duplicar', () => {
    expect(merged.filter((item) => item.name === 'Banana prata')).toHaveLength(1)
    expect(merged.find((item) => item.id === 'seed_banana').favorite).toBe(true)
    expect(merged.find((item) => item.id === 'seed_maca').favorite).toBe(false)
  })
})
