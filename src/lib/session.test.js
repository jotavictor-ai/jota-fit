import { describe, expect, test, vi } from 'vitest'
import { clearAppStorage, signOutAndClear } from './session.js'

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

  test('se outra aba segura o banco, ainda limpa o resto e recarrega', async () => {
    const { calls, deps, storage } = setup({ clearFails: true })
    const result = await signOutAndClear(deps)
    expect(calls.at(-1)).toBe('goTo /entrar')
    expect(deps.queryClient.clear).toHaveBeenCalled()
    expect(storage.keys()).toEqual(['outro-app'])
    expect(result).toEqual({ cacheCleared: false })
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
