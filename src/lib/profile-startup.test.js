import { describe, expect, test, vi } from 'vitest'
import { openProfile } from './profile-startup.js'

const user = { uid: 'owner', displayName: 'Teste' }
const doc = (value) => ({ exists: () => value != null, data: () => value })
const pending = () => {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}
const sources = () => ({
  getCached: vi.fn(async () => doc(null)),
  getServer: vi.fn(async () => doc({ name: 'Servidor' })),
  create: vi.fn(async () => {}),
  onFresh: vi.fn(),
  mark: vi.fn(),
})

describe('abertura de perfil', () => {
  test('perfil do aparelho abre sem esperar rede e recebe versão remota', async () => {
    const remote = pending()
    const injected = { ...sources(), getCached: async () => doc({ name: 'Cache' }), getServer: () => remote.promise }
    await expect(openProfile(user, injected)).resolves.toEqual({ name: 'Cache' })
    expect(injected.mark).toHaveBeenCalledWith('profile-cache')
    expect(injected.onFresh).not.toHaveBeenCalled()
    remote.resolve(doc({ name: 'Servidor' }))
    await remote.promise
    expect(injected.onFresh).toHaveBeenCalledWith({ name: 'Servidor' }, user.uid, { name: 'Cache' })
    expect(injected.create).not.toHaveBeenCalled()
  })
  test('falta de cópia e sem internet não cria perfil', async () => {
    const injected = { ...sources(), getServer: async () => { throw Object.assign(new Error('offline'), { code: 'unavailable' }) } }
    await expect(openProfile(user, injected)).rejects.toMatchObject({ code: 'unavailable' })
    expect(injected.create).not.toHaveBeenCalled()
  })
  test('só depois do servidor confirmar ausência cria com o onboarding original', async () => {
    const injected = { ...sources(), getServer: async () => doc(null) }
    await expect(openProfile(user, injected)).resolves.toMatchObject({ name: 'Teste', role: 'aluno', isNew: true })
    expect(injected.create).toHaveBeenCalledOnce()
    expect(injected.create).toHaveBeenCalledWith(user)
  })
  test('permissão negada sem cache é preservada', async () => {
    const injected = { ...sources(), getServer: async () => { throw Object.assign(new Error('denied'), { code: 'permission-denied' }) } }
    await expect(openProfile(user, injected)).rejects.toMatchObject({ code: 'permission-denied' })
    expect(injected.create).not.toHaveBeenCalled()
  })
})
