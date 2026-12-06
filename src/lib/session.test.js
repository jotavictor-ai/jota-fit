import { describe, expect, test, vi } from 'vitest'
import { clearAppStorage, retryLogoutCleanup, signOutAndClear } from './session.js'

function memoryStorage(initial) {
  const map = new Map(Object.entries(initial))
  return {
    get length() {
      return map.size
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()],
  }
}

function setup({ clearFails = false, signOutFails = false } = {}) {
  const calls = []
  const step = (name, fail = false) =>
    vi.fn(async () => {
      calls.push(name)
      if (fail) throw Object.assign(new Error(name), { code: 'failed-precondition' })
    })
  const storage = memoryStorage({ 'jotafit:emailForSignIn': 'a@b.c', 'jotafit:x': '1', 'outro-app': 'fica' })
  const deps = {
    signOut: step('signOut', signOutFails),
    terminate: step('terminate'),
    clearPersistence: step('clearPersistence', clearFails),
    queryClient: { clear: vi.fn(() => calls.push('queryClient.clear')) },
    storage,
    goTo: vi.fn((path) => calls.push(`goTo ${path}`)),
  }
  return { calls, deps, storage }
}

describe('signOutAndClear', () => {
  test('ordem: signOut, terminate, limpar IndexedDB, react-query, localStorage, /entrar', async () => {
    const { calls, deps, storage } = setup()
    const result = await signOutAndClear(deps)
    expect(calls).toEqual(['signOut', 'terminate', 'clearPersistence', 'queryClient.clear', 'goTo /entrar'])
    expect(storage.keys()).toEqual(['outro-app'])
    expect(result).toEqual({ cacheCleared: true })
  })

  test('duas conexões: failed-precondition informa limpeza pendente e permite nova tentativa após fechar a outra aba', async () => {
    const { calls, deps, storage } = setup()
    let connections = 2
    deps.clearPersistence = vi.fn(async () => {
      calls.push('clearPersistence')
      if (connections > 1) throw Object.assign(new Error('Outra aba aberta'), { code: 'failed-precondition' })
    })
    const result = await signOutAndClear(deps)
    expect(calls.at(-1)).toBe('goTo /entrar?limpeza=pendente')
    expect(deps.queryClient.clear).toHaveBeenCalled()
    expect(storage.keys()).toEqual(['outro-app'])
    expect(result).toEqual({ cacheCleared: false })
    connections = 1
    await expect(retryLogoutCleanup(deps)).resolves.toBeUndefined()
    expect(deps.clearPersistence).toHaveBeenCalledTimes(2)
    expect(calls.at(-1)).toBe('goTo /entrar')
  })

  test('se o signOut falha, não apaga nada e não sai da tela', async () => {
    const { calls, deps, storage } = setup({ signOutFails: true })
    await expect(signOutAndClear(deps)).rejects.toThrow('signOut')
    expect(calls).toEqual(['signOut'])
    expect(deps.goTo).not.toHaveBeenCalled()
    expect(storage.keys()).toHaveLength(3)
  })
})

test('clearAppStorage só remove chaves jotafit:', () => {
  const storage = memoryStorage({ 'jotafit:a': '1', b: '2', 'jotafit:c': '3' })
  clearAppStorage(storage)
  expect(storage.keys()).toEqual(['b'])
})
