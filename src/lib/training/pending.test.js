import { describe, expect, test } from 'vitest'
import { addPending, mergePending, readPending, removePending } from './pending.js'

function memoryStorage() {
  const data = new Map()
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    data,
  }
}

describe('resumos pendentes (concluiu sem internet e sem cópia no aparelho)', () => {
  test('guarda por usuário, junta a mesma sessão, tira quando consertou', () => {
    const storage = memoryStorage()
    addPending('joao', { sessionId: 's1', exerciseIds: ['bench'], training: false }, storage)
    addPending('joao', { sessionId: 's1', exerciseIds: ['bench', 'fly'], training: true }, storage)
    addPending('joao', { sessionId: 's2', exerciseIds: [], training: true }, storage)
    // Só os relatórios (stats/reports) ficaram de fora: também é pendência.
    addPending('joao', { sessionId: 's3', exerciseIds: [], training: false, reports: true }, storage)
    addPending('joao', { sessionId: 's2', exerciseIds: [], training: false, reports: true }, storage)
    expect(readPending('joao', storage)).toEqual([
      { sessionId: 's1', exerciseIds: ['bench', 'fly'], training: true, reports: false },
      { sessionId: 's2', exerciseIds: [], training: true, reports: true },
      { sessionId: 's3', exerciseIds: [], training: false, reports: true },
    ])
    expect(readPending('ana', storage)).toEqual([])
    removePending('joao', ['s1'], storage)
    expect(readPending('joao', storage).map((entry) => entry.sessionId)).toEqual(['s2', 's3'])
    removePending('joao', ['s2', 's3'], storage)
    expect(storage.data.size).toBe(0)
  })

  test('nada pendente não grava; lixo no armazenamento vira lista vazia', () => {
    const storage = memoryStorage()
    addPending('joao', { sessionId: 's1', exerciseIds: [], training: false }, storage)
    expect(storage.data.size).toBe(0)
    storage.setItem('jotafit:resumos-pendentes:joao', '{quebrado')
    expect(readPending('joao', storage)).toEqual([])
    expect(mergePending([], { sessionId: 's9', exerciseIds: ['a', 'a'] })).toEqual([{ sessionId: 's9', exerciseIds: ['a'], training: false, reports: false }])
  })
})
