import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { readCacheFirst, serverOrCache } from './reads.js'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const offline = () => Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' })

describe('servidor com prazo, cache como reserva', () => {
  test('servidor respondeu a tempo: vale o servidor', async () => {
    await expect(serverOrCache(() => Promise.resolve('servidor'), () => Promise.resolve('cache'))).resolves.toBe('servidor')
  })

  test('sinal ruim: passou do prazo, vale o cache (sem esperar o servidor)', async () => {
    const result = serverOrCache(() => new Promise(() => {}), () => Promise.resolve('cache'), 1000)
    await vi.advanceTimersByTimeAsync(1000)
    await expect(result).resolves.toBe('cache')
  })

  test('offline: o erro do SDK cai para o cache (que sabe que o documento não existe)', async () => {
    await expect(serverOrCache(() => Promise.reject(offline()), () => Promise.resolve('não existe'))).resolves.toBe('não existe')
  })

  test('sem servidor e sem cópia: erro unavailable, nunca "não existe"', async () => {
    await expect(serverOrCache(() => Promise.reject(offline()), () => Promise.reject(new Error('miss')))).rejects.toMatchObject({ code: 'unavailable' })
  })

  test('outro erro do servidor (sem permissão) não é mascarado pelo cache', async () => {
    const denied = Object.assign(new Error('x'), { code: 'permission-denied' })
    await expect(serverOrCache(() => Promise.reject(denied), () => Promise.resolve('cache'))).rejects.toMatchObject({ code: 'permission-denied' })
  })
})

describe('cache primeiro, servidor em segundo plano', () => {
  const snap = (label, fromCache) => ({ label, metadata: { fromCache } })

  test('com cópia no aparelho: devolve na hora e entrega a versão do servidor depois', async () => {
    const fresh = []
    const result = await readCacheFirst('ref', (value) => fresh.push(value.label), {
      fromCache: () => Promise.resolve(snap('cache', true)),
      fromServer: () => Promise.resolve(snap('servidor', false)),
    })
    expect(result.label).toBe('cache')
    await vi.runAllTimersAsync()
    expect(fresh).toEqual(['servidor'])
  })

  test('sem cópia: vai ao servidor; sem os dois, unavailable', async () => {
    const miss = () => Promise.reject(new Error('miss'))
    await expect(readCacheFirst('ref', null, { fromCache: miss, fromServer: () => Promise.resolve(snap('servidor', false)) })).resolves.toMatchObject({ label: 'servidor' })
    await expect(readCacheFirst('ref', null, { fromCache: miss, fromServer: () => Promise.reject(offline()) })).rejects.toMatchObject({ code: 'unavailable' })
  })
})
