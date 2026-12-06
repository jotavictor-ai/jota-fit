import { getDocs } from 'firebase/firestore'
import { afterEach, expect, test, vi } from 'vitest'
import { getHistoryPage } from './store'

vi.mock('firebase/firestore', { spy: true })
afterEach(() => vi.unstubAllGlobals())

function consulta(fromCache, status = ['active']) {
  return { docs: status.map((value, i) => ({ id: String(i), data: () => ({ status: value, date: '2026-12-01' }) })), metadata: { fromCache } }
}

test('nem cache vazio nem uma sessão em andamento confirmam ausência de treinos concluídos', async () => {
  for (const estados of [[], ['active']]) {
    vi.mocked(getDocs).mockResolvedValueOnce(consulta(true, estados))
    await expect(getHistoryPage('ana')).rejects.toMatchObject({ code: 'unavailable' })
  }
})

test('histórico vazio confirmado volta offline e deixa de valer depois de haver um treino concluído', async () => {
  const itens = new Map()
  vi.stubGlobal('localStorage', { getItem: (key) => itens.get(key) ?? null, setItem: (key, val) => itens.set(key, val), removeItem: (key) => itens.delete(key) })
  vi.mocked(getDocs).mockResolvedValueOnce(consulta(false)).mockResolvedValueOnce(consulta(true))
  await expect(getHistoryPage('ana')).resolves.toEqual({ sessions: [], cursor: null })
  await expect(getHistoryPage('ana')).resolves.toEqual({ sessions: [], cursor: null })
  vi.mocked(getDocs).mockResolvedValueOnce(consulta(true, ['done'])).mockResolvedValueOnce(consulta(true))
  expect((await getHistoryPage('ana')).sessions[0].status).toBe('done')
  await expect(getHistoryPage('ana')).rejects.toMatchObject({ code: 'unavailable' })
})
