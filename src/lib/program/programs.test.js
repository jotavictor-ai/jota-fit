import { getDocs, getDocsFromCache } from 'firebase/firestore'
import { afterEach, expect, test, vi } from 'vitest'
import { getActiveProgram, otherActiveIds } from './programs'

vi.mock('firebase/firestore', { spy: true })

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const vazio = (fromCache) => ({ docs: [], empty: true, metadata: { fromCache } })

test('sem informação anterior, cache vazio não prova que é o primeiro programa do aluno', async () => {
  vi.mocked(getDocs).mockResolvedValue(vazio(true))
  await expect(getActiveProgram('ana')).rejects.toMatchObject({ code: 'unavailable' })
  await expect(otherActiveIds('ana', 'novo')).rejects.toMatchObject({ code: 'unavailable' })
})

test('ausência confirmada permite montar o primeiro programa offline somente para o mesmo aluno', async () => {
  const itens = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (key) => itens.get(key) ?? null,
    setItem: (key, value) => itens.set(key, value),
    removeItem: (key) => itens.delete(key),
  })
  vi.mocked(getDocs).mockResolvedValueOnce(vazio(false)).mockResolvedValue(vazio(true))
  await expect(getActiveProgram('ana')).resolves.toBeNull()
  await expect(otherActiveIds('ana', 'novo')).resolves.toEqual([])
  await expect(otherActiveIds('rui', 'novo')).rejects.toMatchObject({ code: 'unavailable' })
})

test('resposta rápida dos programas ativos dispensa a segunda leitura no aparelho', async () => {
  vi.useFakeTimers()
  vi.mocked(getDocs).mockResolvedValueOnce({ empty: false, metadata: { fromCache: false }, docs: [{ id: 'atual' }, { id: 'outro' }] })
  vi.mocked(getDocsFromCache).mockResolvedValue({ docs: [] })
  await expect(otherActiveIds('ana', 'atual')).resolves.toEqual(['outro'])
  await vi.advanceTimersByTimeAsync(3001)
  expect(getDocs).toHaveBeenCalledTimes(1)
  expect(getDocsFromCache).not.toHaveBeenCalled()
})

test('servidor sem resposta por três segundos recupera os outros programas do cache', async () => {
  vi.useFakeTimers()
  vi.mocked(getDocs).mockReturnValueOnce(new Promise(() => {}))
  vi.mocked(getDocsFromCache).mockResolvedValueOnce({ empty: false, metadata: { fromCache: true }, docs: [{ id: 'outro' }, { id: 'atual' }] })
  const ids = otherActiveIds('ana', 'atual')
  await vi.advanceTimersByTimeAsync(2999)
  expect(getDocsFromCache).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await expect(ids).resolves.toEqual(['outro'])
  expect(getDocsFromCache).toHaveBeenCalledTimes(1)
})
