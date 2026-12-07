import { afterEach, expect, test, vi } from 'vitest'
import { getDocFromServer, getDocs, getDocsFromServer, writeBatch } from 'firebase/firestore'
import { commitV2Writes, readFoodDayV2, readProgramV2 } from './jf07-firestore'

vi.mock('firebase/firestore', { spy: true })
afterEach(() => vi.clearAllMocks())

test('leitor v2 busca dias e itens na ordem dos IDs e recusa lacunas', async () => {
  vi.mocked(getDocs)
    .mockResolvedValueOnce({ docs: [{ ref: { path: 'users/ana/programs/p1/days/00' }, data: () => ({ id: 'd', name: 'D', focus: '', itemCount: 1 }) }] })
    .mockResolvedValueOnce({ docs: [{ ref: { path: 'users/ana/programs/p1/days/00/items/00' }, data: () => ({ id: 'i' }) }] })
  await expect(readProgramV2('users/ana/programs/p1', { dayCount: 1 })).resolves.toMatchObject({ days: [{ items: [{ id: 'i' }] }] })
  // Lacuna de verdade: nem o pai relido do servidor fecha a conta.
  vi.mocked(getDocs).mockResolvedValueOnce({ docs: [] })
  vi.mocked(getDocFromServer).mockResolvedValueOnce({ exists: () => true, data: () => ({ dayCount: 1 }) })
  vi.mocked(getDocsFromServer).mockResolvedValueOnce({ docs: [] })
  await expect(readProgramV2('users/ana/programs/p1', { dayCount: 1 })).rejects.toThrow(/incompleto/i)
})

test('leitor v2 relê o pai do servidor quando o pai do cache aponta para filho já apagado', async () => {
  const item = (id) => ({ ref: { path: `users/ana/foodDays/2026-12-06/items/${id}` }, data: () => ({ id }) })
  vi.mocked(getDocs).mockResolvedValueOnce({ docs: [item('a')] })
  vi.mocked(getDocFromServer).mockResolvedValueOnce({ exists: () => true, data: () => ({ itemOrder: ['a'], waterMl: 300 }) })
  vi.mocked(getDocsFromServer).mockResolvedValueOnce({ docs: [item('a')] })
  const day = await readFoodDayV2('users/ana/foodDays/2026-12-06', { itemOrder: ['a', 'b'], waterMl: 0 })
  expect(day.items.map((entry) => entry.id)).toEqual(['a'])
  expect(day.waterMl).toBe(300)
  expect(getDocFromServer).toHaveBeenCalledTimes(1)
})

test('leitor v2 só do servidor não tenta de novo', async () => {
  vi.mocked(getDocsFromServer).mockResolvedValueOnce({ docs: [] })
  await expect(readFoodDayV2('users/ana/foodDays/2026-12-06', { itemOrder: ['a'] }, { serverOnly: true })).rejects.toThrow(/incompleto/i)
  expect(getDocFromServer).not.toHaveBeenCalled()
})

test('gravador nunca envia lote com mais de 400 operações', async () => {
  const sizes = []
  const writes = Array.from({ length: 401 }, (_, index) => ({ path: `users/ana/foodDays/d/items/${String(index).padStart(3, '0')}`, data: { id: `${index}` } }))
  vi.mocked(writeBatch).mockImplementation(() => { sizes.push(0); return {
    set: () => { sizes[sizes.length - 1] += 1 },
    update: () => { sizes[sizes.length - 1] += 1 },
    commit: () => Promise.resolve(),
  } })
  await commitV2Writes(writes)
  expect(sizes).toEqual([400, 1])
})

test('gravador enfileira todos os lotes sem esperar confirmação do primeiro', () => {
  const sent = []
  const writes = Array.from({ length: 401 }, (_, index) => ({ path: `users/ana/sessions/s1/exercises/00/sets/${index}`, data: { done: false } }))
  vi.mocked(writeBatch).mockImplementation(() => ({
    set: () => {},
    update: () => {},
    commit: () => { sent.push('lote'); return new Promise(() => {}) },
  }))
  void commitV2Writes(writes)
  expect(sent).toHaveLength(2)
})
