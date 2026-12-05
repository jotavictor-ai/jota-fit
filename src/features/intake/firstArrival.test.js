import { describe, expect, it } from 'vitest'
import { nextArrival, readArrival, updateArrival } from './firstArrival'

describe('primeira chegada ao Hoje', () => {
  it('uma conta existente não recebe a chegada, mesmo completando a ficha', () => {
    expect(nextArrival(null, 'completed')).toBe(null)
  })

  it('deixar para depois preserva a origem até concluir a ficha', () => {
    const started = nextArrival(null, 'new-profile')
    expect(started).toBe('started')
    expect(nextArrival(started, 'visited')).toBe('started')
    expect(nextArrival(started, 'completed')).toBe('ready')
  })

  it('consome a chegada na primeira visita, inclusive depois de editar', () => {
    expect(nextArrival('ready', 'visited')).toBe(null)
    expect(nextArrival(null, 'visited')).toBe(null)
    expect(nextArrival(null, 'completed')).toBe(null)
  })

  it('mantém o sinal somente para o dono no mesmo aparelho', () => {
    const records = new Map()
    const storage = { getItem: key => records.get(key), setItem: (key, value) => records.set(key, value), removeItem: key => records.delete(key) }
    updateArrival('nova', 'new-profile', storage)
    updateArrival('nova', 'completed', storage)
    expect(readArrival('nova', storage)).toBe('ready')
    expect(readArrival('joao', storage)).toBe(null)
    updateArrival('nova', 'visited', storage)
    expect(readArrival('nova', storage)).toBe(null)
  })
})
