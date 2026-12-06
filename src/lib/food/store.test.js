import { getDocs } from 'firebase/firestore'
import { expect, test, vi } from 'vitest'
import { getRecentDays, listFoods, listMeals } from './store'

vi.mock('firebase/firestore', { spy: true })

test.each([getRecentDays, listFoods, listMeals])('%s distingue cache sem documentos de lista vazia confirmada', async (ler) => {
  vi.mocked(getDocs).mockResolvedValueOnce({ empty: true, metadata: { fromCache: true }, docs: [] })
  await expect(ler('ana')).rejects.toMatchObject({ code: 'unavailable' })
  vi.mocked(getDocs).mockResolvedValueOnce({ empty: true, metadata: { fromCache: false }, docs: [] })
  await expect(ler('ana')).resolves.toEqual([])
})
