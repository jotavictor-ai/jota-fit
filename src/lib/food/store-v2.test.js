import { afterEach, expect, test, vi } from 'vitest'
import { getDocFromCache, writeBatch } from 'firebase/firestore'
import { readFoodDayV2 } from '@/lib/jf07-firestore'
import { addToDayDoc, getFoodDay } from './store'

vi.mock('firebase/firestore', { spy: true })
vi.mock('@/lib/jf07-firestore', { spy: true })
afterEach(() => vi.clearAllMocks())

const date = '2026-10-16'
const path = `users/ana/foodDays/${date}`
const totals = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
const item = { id: 'it123', slot: 'cafe', foodId: null, name: 'Banana', brand: null, qty: { servings: 1 }, per: { label: '1 porção', grams: null, ...totals }, ...totals, source: 'texto', createdAt: 1000 }

test('leitura de dia v2 devolve itens dos filhos à tela', async () => {
  vi.mocked(getDocFromCache).mockResolvedValue({ exists: () => true, id: date, ref: { path }, data: () => ({ date, items: [], itemOrder: ['it123'], schemaVersion: 2, waterMl: 0, totals }) })
  vi.mocked(readFoodDayV2).mockResolvedValue({ date, items: [item], itemOrder: ['it123'], schemaVersion: 2, waterMl: 0, totals })
  await expect(getFoodDay('ana', date)).resolves.toMatchObject({ items: [{ id: 'it123' }] })
})

test('adição em dia v2 grava filho pelo ID do item e mantém ordem no pai', async () => {
  const writes = []
  vi.mocked(getDocFromCache).mockResolvedValue({ exists: () => true, id: date, ref: { path }, data: () => ({ date, items: [], itemOrder: [], schemaVersion: 2, waterMl: 0, totals }) })
  vi.mocked(writeBatch).mockImplementation(() => ({
    set: (ref, data) => writes.push({ path: ref.path, data }),
    commit: () => Promise.resolve(),
  }))
  await addToDayDoc('ana', date, [item])
  expect(writes.map((write) => write.path)).toEqual([path, `${path}/items/it123`])
})
