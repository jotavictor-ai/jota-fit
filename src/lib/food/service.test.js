import { beforeEach, describe, expect, test, vi } from 'vitest'

// Firestore fora do teste: o serviço conversa só com o store (simulado aqui).
vi.mock('./store', () => ({
  commitWeight: vi.fn(() => Promise.resolve()),
  commitWeightRemoval: vi.fn(() => Promise.resolve()),
  createFoodDoc: vi.fn(() => Promise.resolve()),
  getBodyStatsFresh: vi.fn(),
  getFood: vi.fn(),
  getOldestWeights: vi.fn(),
}))

const store = await import('./store')
const { lookupBarcode, registerWeight, removeWeightEntry } = await import('./service')
const { applyWeight } = await import('./weight')

const COCA = {
  status: 1,
  product: {
    brands: 'Coca-Cola',
    product_name: 'Refrigerante Coca-Cola 2Lt',
    serving_quantity: 200,
    serving_quantity_unit: 'ml',
    serving_size: '200ml',
    nutriments: { 'energy-kcal_serving': 85, carbohydrates_serving: 21, proteins_serving: 0, fat_serving: 0 },
  },
}
const json = (status, body) => () => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) })

beforeEach(() => vi.clearAllMocks())

describe('código de barras', () => {
  test('já conhecido no aparelho: não vai ao Open Food Facts', async () => {
    store.getFood.mockResolvedValue({ id: 'bc-7894900011517', name: 'Coca' })
    const fetchImpl = vi.fn()
    await expect(lookupBarcode('ana', '7894900011517', { fetchImpl })).resolves.toEqual({ status: 'cached', food: { id: 'bc-7894900011517', name: 'Coca' } })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  test('achou no OFF: guarda como bc-<código> e devolve o alimento', async () => {
    store.getFood.mockResolvedValue(null)
    const result = await lookupBarcode('ana', '7894900011517', { fetchImpl: json(200, COCA) })
    expect(result.status).toBe('found')
    expect(result.food).toMatchObject({ id: 'bc-7894900011517', name: 'Refrigerante Coca-Cola 2Lt', servingLabel: '200 ml', kcal: 85, source: 'off', favorite: false })
    expect(store.createFoodDoc).toHaveBeenCalledWith('ana', 'bc-7894900011517', expect.objectContaining({ barcode: '7894900011517', kcal: 85 }))
  })

  test('sem tabela nutricional, não encontrado ou sem rede: não grava nada', async () => {
    store.getFood.mockResolvedValue(null)
    const empty = { status: 1, product: { product_name: 'Castanha', nutriments: {} } }
    await expect(lookupBarcode('ana', '7890000000001', { fetchImpl: json(200, empty) })).resolves.toMatchObject({ status: 'incomplete', draft: { name: 'Castanha', barcode: '7890000000001' } })
    await expect(lookupBarcode('ana', '7890000000002', { fetchImpl: json(404, { status: 0 }) })).resolves.toEqual({ status: 'not-found', code: '7890000000002' })
    await expect(lookupBarcode('ana', '7890000000003', { fetchImpl: () => Promise.reject(new TypeError('Failed to fetch')) })).resolves.toEqual({ status: 'offline', code: '7890000000003' })
    expect(store.createFoodDoc).not.toHaveBeenCalled()
  })

  test('cache ilegível (sem rede e sem cópia) não impede de perguntar ao OFF', async () => {
    store.getFood.mockRejectedValue(Object.assign(new Error('x'), { code: 'unavailable' }))
    await expect(lookupBarcode('ana', '7894900011517', { fetchImpl: json(200, COCA) })).resolves.toMatchObject({ status: 'found' })
  })
})

describe('peso', () => {
  test('sem rede e sem cópia do resumo: recusa (recalcular do zero apagaria o histórico)', async () => {
    store.getBodyStatsFresh.mockRejectedValue(Object.assign(new Error('x'), { code: 'unavailable' }))
    await expect(registerWeight('ana', { date: '2026-10-15', weightKg: 82 })).rejects.toMatchObject({ code: 'unavailable' })
    expect(store.commitWeight).not.toHaveBeenCalled()
  })

  test('registrar grava peso e resumo juntos', async () => {
    store.getBodyStatsFresh.mockResolvedValue(applyWeight(null, { date: '2026-10-01', weightKg: 84 }))
    const { stats } = await registerWeight('ana', { date: '2026-10-15', weightKg: 83 })
    expect(stats.last).toEqual({ date: '2026-10-15', weightKg: 83 })
    expect(store.commitWeight).toHaveBeenCalledWith('ana', { date: '2026-10-15', weightKg: 83 }, stats)
  })

  test('excluir o inicial com 90 registros cheios busca o próximo mais antigo no servidor', async () => {
    let stats = null
    for (let day = 1; day <= 95; day += 1) {
      const date = new Date(Date.UTC(2026, 5, day)).toISOString().slice(0, 10)
      stats = applyWeight(stats, { date, weightKg: 90 - day * 0.05 })
    }
    store.getBodyStatsFresh.mockResolvedValue(stats)
    store.getOldestWeights.mockResolvedValue([stats.first, { date: '2026-06-02', weightKg: 89.9 }])
    const result = await removeWeightEntry('ana', stats.first.date)
    expect(store.getOldestWeights).toHaveBeenCalled()
    expect(result.stats.first).toEqual({ date: '2026-06-02', weightKg: 89.9 })
  })
})
