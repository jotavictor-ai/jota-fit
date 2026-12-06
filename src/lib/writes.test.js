import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { settleWrite } from './writes.js'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('settleWrite', () => {
  test('servidor confirmou a tempo: saved', async () => {
    const write = deferred()
    const result = settleWrite(write.promise, { ms: 1000 })
    write.resolve()
    await expect(result).resolves.toBe('saved')
  })

  test('sem resposta no prazo (offline): queued', async () => {
    const write = deferred()
    const result = settleWrite(write.promise, { ms: 1000 })
    vi.advanceTimersByTime(1000)
    await expect(result).resolves.toBe('queued')
  })

  test('erro antes do prazo rejeita (ex.: sem permissão)', async () => {
    const write = deferred()
    const result = settleWrite(write.promise, { ms: 1000 })
    write.reject(Object.assign(new Error('x'), { code: 'permission-denied' }))
    await expect(result).rejects.toMatchObject({ code: 'permission-denied' })
  })

  test('erro depois do prazo vai para onLateError', async () => {
    const write = deferred()
    const onLateError = vi.fn()
    const result = settleWrite(write.promise, { ms: 1000, onLateError })
    vi.advanceTimersByTime(1000)
    await expect(result).resolves.toBe('queued')
    write.reject(new Error('tarde'))
    await vi.runAllTimersAsync()
    expect(onLateError).toHaveBeenCalledWith(expect.objectContaining({ message: 'tarde' }))
  })

  test('confirmação depois do prazo atualiza o estado enfileirado', async () => {
    const write = deferred()
    const onLateSuccess = vi.fn()
    const result = settleWrite(write.promise, { ms: 1000, onLateSuccess })
    vi.advanceTimersByTime(1000)
    await expect(result).resolves.toBe('queued')
    write.resolve()
    await Promise.resolve()
    expect(onLateSuccess).toHaveBeenCalledOnce()
  })
})
