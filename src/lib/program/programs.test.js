import { getDoc, getDocs } from 'firebase/firestore'
import { afterEach, expect, test, vi } from 'vitest'
import { getActiveProgram } from './programs'

vi.mock('firebase/firestore', { spy: true })

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

test('sem cópia do perfil e sem servidor, não presume programa ativo', async () => {
  vi.mocked(getDoc).mockRejectedValue(Object.assign(new Error('offline'), { code: 'unavailable' }))
  await expect(getActiveProgram('ana')).rejects.toMatchObject({ code: 'unavailable' })
})

test('perfil sem ponteiro retorna vazio mesmo com flags active nos programas', async () => {
  vi.mocked(getDoc).mockResolvedValue({ exists: () => true, data: () => ({}) })
  await expect(getActiveProgram('ana')).resolves.toBeNull()
  expect(getDocs).not.toHaveBeenCalled()
})

test('ponteiro escolhe o programa v1 mesmo quando active está falso', async () => {
  vi.mocked(getDoc)
    .mockResolvedValueOnce({ exists: () => true, data: () => ({ activeProgramId: 'p1' }) })
    .mockResolvedValueOnce({ exists: () => true, id: 'p1', data: () => ({ name: 'Plano', active: false, days: [] }) })
  await expect(getActiveProgram('ana')).resolves.toMatchObject({ id: 'p1', name: 'Plano' })
  expect(getDocs).not.toHaveBeenCalled()
})
