import { describe, expect, test, vi } from 'vitest'
import { barcodeFoodId, fetchOffProduct, mapOffProduct, normalizeBarcode, offProductUrl, parseServing } from './off.js'

// Resposta real do OFF (fields do app), 15/10/2026.
const COCA = {
  brands: 'Coca-Cola',
  nutriments: {
    carbohydrates_100g: 10.5,
    carbohydrates_serving: 21,
    'energy-kcal_100g': 42.5,
    'energy-kcal_serving': 85,
    energy_100g: 177.82,
    energy_serving: 356,
    fat_100g: 0,
    fat_serving: 0,
    proteins_100g: 0,
    proteins_serving: 0,
  },
  nutrition_data_per: '100ml',
  product_name: 'Refrigerante Coca-Cola 2Lt',
  product_name_pt: 'Refrigerante Coca-Cola 2Lt',
  serving_quantity: 200,
  serving_quantity_unit: 'ml',
  serving_size: '200ml',
}

describe('produto do Open Food Facts vira alimento', () => {
  test('bebida com porção em ml: rótulo por porção, em ml', () => {
    expect(mapOffProduct(COCA, '7894900011517')).toEqual({
      ok: true,
      food: {
        name: 'Refrigerante Coca-Cola 2Lt',
        brand: 'Coca-Cola',
        barcode: '7894900011517',
        source: 'off',
        servingLabel: '200 ml',
        servingGrams: 200,
        kcal: 85,
        proteinG: 0,
        carbsG: 21,
        fatG: 0,
        fiberG: 0,
      },
    })
  })

  test('só valores por 100 g: porção de 100 g; nome em português e primeira marca', () => {
    const product = {
      product_name: 'Granola',
      product_name_pt: 'Granola tradicional',
      brands: 'Marca A, Marca B',
      nutriments: { 'energy-kcal_100g': 420.4, proteins_100g: 9.26, carbohydrates_100g: 66.04, fat_100g: 13.33, fiber_100g: 7.1 },
    }
    expect(mapOffProduct(product, '7890000000001').food).toMatchObject({
      name: 'Granola tradicional',
      brand: 'Marca A',
      servingLabel: '100 g',
      servingGrams: 100,
      kcal: 420,
      proteinG: 9.3,
      carbsG: 66,
      fatG: 13.3,
      fiberG: 7.1,
    })
  })

  test('por 100 ml sem porção: 100 ml', () => {
    const product = { product_name: 'Leite', nutrition_data_per: '100ml', nutriments: { 'energy-kcal_100g': 61, proteins_100g: 3.2, carbohydrates_100g: 4.7, fat_100g: 3.2 } }
    expect(mapOffProduct(product, '7890000000002').food).toMatchObject({ servingLabel: '100 ml', servingGrams: 100, kcal: 61 })
  })

  test('porção só no texto ("30 g"): macros proporcionais aos 100 g', () => {
    const product = { product_name: 'Biscoito', serving_size: '30 g', nutriments: { 'energy-kcal_100g': 450, proteins_100g: 6, carbohydrates_100g: 70, fat_100g: 16, fiber_100g: 2 } }
    expect(mapOffProduct(product, '7890000000003').food).toMatchObject({ servingLabel: '30 g', servingGrams: 30, kcal: 135, proteinG: 1.8, carbsG: 21, fatG: 4.8, fiberG: 0.6 })
  })

  test('energia só em kJ é convertida', () => {
    const product = { product_name: 'Barra', nutriments: { energy_100g: 1674, proteins_100g: 20, carbohydrates_100g: 40, fat_100g: 15 } }
    expect(mapOffProduct(product, '7890000000004').food.kcal).toBe(400)
  })

  test('porção sem peso ("1 unidade") fica só em porções', () => {
    const product = { product_name: 'Pão de mel', serving_size: '1 unidade', nutriments: { 'energy-kcal_serving': 150, proteins_serving: 2, carbohydrates_serving: 25, fat_serving: 5 } }
    expect(mapOffProduct(product, '7890000000005').food).toMatchObject({ servingLabel: '1 unidade', servingGrams: null, kcal: 150 })
  })

  test('produto sem tabela nutricional não vira 0 kcal: volta rascunho para digitar o rótulo', () => {
    const result = mapOffProduct({ product_name: 'Castanha do Pará', brands: 'Empório', nutriments: {} }, '7890000000006')
    expect(result.ok).toBe(false)
    expect(result.reason).toBe('sem-nutrientes')
    expect(result.draft).toEqual({ name: 'Castanha do Pará', brand: 'Empório', barcode: '7890000000006', source: 'off', servingLabel: '100 g', servingGrams: 100 })
    expect(mapOffProduct({ nutriments: { 'energy-kcal_100g': 200 } }, '7890000000007').ok).toBe(false)
  })

  test('sem nome: "Produto <código>"; nome longo é cortado em 80', () => {
    expect(mapOffProduct({ nutriments: COCA.nutriments }, '7890000000008').food.name).toBe('Produto 7890000000008')
    expect(mapOffProduct({ ...COCA, product_name_pt: 'x'.repeat(200) }, '7890000000009').food.name).toHaveLength(80)
  })
})

describe('código de barras', () => {
  test('só dígitos, de 8 a 14', () => {
    expect(normalizeBarcode('789 100-0100103')).toBe('7891000100103')
    expect(normalizeBarcode('1234567')).toBeNull()
    expect(normalizeBarcode('123456789012345')).toBeNull()
    expect(normalizeBarcode(null)).toBeNull()
    expect(barcodeFoodId('7891000100103')).toBe('bc-7891000100103')
  })

  test('porção no texto', () => {
    expect(parseServing('200ml')).toEqual({ amount: 200, unit: 'ml' })
    expect(parseServing('1 copo (200 ml)')).toEqual({ amount: 200, unit: 'ml' })
    expect(parseServing('2,5 g')).toEqual({ amount: 2.5, unit: 'g' })
    expect(parseServing('1 unidade')).toBeNull()
  })
})

describe('consulta ao OFF', () => {
  const json = (status, body) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) })

  test('URL com os campos do app e a identificação do Jota Fit', () => {
    const url = offProductUrl('7894900011517')
    expect(url).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/7894900011517\.json\?/)
    expect(url).toContain('fields=product_name,product_name_pt,brands,nutriments,serving_size,serving_quantity')
    expect(url).toContain('app_name=JotaFit')
  })

  test('achou, não achou (404 ou status 0)', async () => {
    await expect(fetchOffProduct('1', { fetchImpl: () => json(200, { status: 1, product: COCA }) })).resolves.toEqual({ status: 'found', product: COCA })
    await expect(fetchOffProduct('1', { fetchImpl: () => json(404, { status: 0 }) })).resolves.toEqual({ status: 'not-found' })
    await expect(fetchOffProduct('1', { fetchImpl: () => json(200, { status: 0 }) })).resolves.toEqual({ status: 'not-found' })
  })

  test('sem rede, erro do servidor ou demora: unavailable', async () => {
    await expect(fetchOffProduct('1', { fetchImpl: () => Promise.reject(new TypeError('Failed to fetch')) })).rejects.toMatchObject({ code: 'unavailable' })
    await expect(fetchOffProduct('1', { fetchImpl: () => json(503, {}) })).rejects.toMatchObject({ code: 'unavailable' })
    vi.useFakeTimers()
    const hanging = (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    const result = fetchOffProduct('1', { fetchImpl: hanging, timeoutMs: 1000 })
    const check = expect(result).rejects.toMatchObject({ code: 'unavailable' })
    await vi.advanceTimersByTimeAsync(1000)
    await check
    vi.useRealTimers()
  })
})
