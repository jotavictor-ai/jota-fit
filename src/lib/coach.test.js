import { getDocs } from 'firebase/firestore'
import { expect, test, vi } from 'vitest'
import { listMyCoaches } from './coach'

vi.mock('firebase/firestore', { spy: true })

test('consulta vazia de vínculos só confirma ausência quando vem do servidor', async () => {
  vi.mocked(getDocs).mockResolvedValueOnce({ empty: true, docs: [], metadata: { fromCache: true } })
  await expect(listMyCoaches('ana')).rejects.toMatchObject({ code: 'unavailable' })
  vi.mocked(getDocs).mockResolvedValueOnce({ empty: true, docs: [], metadata: { fromCache: false } })
  await expect(listMyCoaches('ana')).resolves.toEqual([])
})
