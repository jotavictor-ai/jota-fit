import { getDocs, getDocsFromCache } from 'firebase/firestore'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { listOpenInvites, listStudents } from './coach'
import { listAlternatePrograms } from './program/programs'
import { listSupplements } from './supplements/store'

vi.mock('firebase/firestore', { spy: true })

const vazio = (fromCache) => ({ empty: true, docs: [], metadata: { fromCache } })

beforeEach(() => {
  const itens = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (key) => itens.get(key) ?? null,
    setItem: (key, value) => itens.set(key, value),
    removeItem: (key) => itens.delete(key),
  })
  vi.mocked(getDocs).mockResolvedValue(vazio(true))
  vi.mocked(getDocsFromCache).mockResolvedValue(vazio(true))
})
afterEach(() => vi.unstubAllGlobals())

test.each([listStudents, listOpenInvites, listSupplements, listAlternatePrograms])('%s distingue cache desconhecido de ausência confirmada para o mesmo dono', async (ler) => {
  await expect(ler('ana')).rejects.toMatchObject({ code: 'unavailable' })
  vi.mocked(getDocs).mockResolvedValueOnce(vazio(false))
  await expect(ler('ana')).resolves.toEqual([])
  await expect(ler('ana')).resolves.toEqual([])
  await expect(ler('rui')).rejects.toMatchObject({ code: 'unavailable' })
})

test('lista de alunos confirmada vazia não confirma ausência de convites', async () => {
  vi.mocked(getDocs).mockResolvedValueOnce(vazio(false))
  await expect(listStudents('joao')).resolves.toEqual([])
  await expect(listOpenInvites('joao')).rejects.toMatchObject({ code: 'unavailable' })
})
