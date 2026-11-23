import { describe, expect, test, vi } from 'vitest'
import { knownEmptyState, readActiveState } from './active-state.js'

const offline = () => Object.assign(new Error('offline'), { code: 'unavailable' })
const denied = () => Object.assign(new Error('denied'), { code: 'permission-denied' })
const session = { id: 's1' }
const deferred = () => {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}
const input = () => ({
  fromCache: vi.fn(async () => null),
  fromServer: vi.fn(async () => { throw offline() }),
  readKnownEmpty: vi.fn(() => false),
  writeKnownEmpty: vi.fn(),
})

describe('certeza da sessão ativa', () => {
  test('cache positivo abre imediatamente e correção remota vem depois', async () => {
    const remote = deferred()
    const onServer = vi.fn()
    const sources = { ...input(), fromCache: async () => session, fromServer: () => remote.promise, onServer }
    await expect(readActiveState(sources)).resolves.toBe(session)
    remote.resolve(null)
    await vi.waitFor(() => expect(onServer).toHaveBeenCalledWith(null))
    expect(sources.writeKnownEmpty).toHaveBeenCalledWith(true)
  })
  test('cache vazio sem prova é desconhecido, nunca ausência', async () => {
    await expect(readActiveState(input())).rejects.toMatchObject({ code: 'unavailable' })
  })
  test('offline preserva ausência recente comprovada só com consulta ao cache bem-sucedida', async () => {
    const sources = { ...input(), readKnownEmpty: () => true }
    await expect(readActiveState(sources)).resolves.toBeNull()
    await expect(readActiveState({ ...sources, fromCache: async () => { throw offline() } }))
      .rejects.toMatchObject({ code: 'unavailable' })
  })
  test('permissão negada não se torna ausência mesmo com prova anterior', async () => {
    await expect(readActiveState({ ...input(), readKnownEmpty: () => true, fromServer: async () => { throw denied() } }))
      .rejects.toMatchObject({ code: 'permission-denied' })
  })
  test('ausência de servidor vira prova; sessão positiva limpa prova anterior', async () => {
    const sources = input()
    await expect(readActiveState({ ...sources, fromServer: async () => null })).resolves.toBeNull()
    expect(sources.writeKnownEmpty).toHaveBeenLastCalledWith(true)
    await expect(readActiveState({ ...sources, fromServer: async () => session })).resolves.toBe(session)
    expect(sources.writeKnownEmpty).toHaveBeenLastCalledWith(false)
  })
  test('prova expira, não cruza contas e pode ser retirada', () => {
    const memory = new Map()
    const storage = { getItem: (key) => memory.get(key), setItem: (key, value) => memory.set(key, value), removeItem: (key) => memory.delete(key) }
    const a = knownEmptyState('a', { storage, now: () => 1000, ttl: 100 })
    a.write(true)
    expect(a.read()).toBe(true)
    expect(knownEmptyState('b', { storage, now: () => 1000, ttl: 100 }).read()).toBe(false)
    expect(knownEmptyState('a', { storage, now: () => 1101, ttl: 100 }).read()).toBe(false)
    a.write(false)
    expect(a.read()).toBe(false)
  })
})
