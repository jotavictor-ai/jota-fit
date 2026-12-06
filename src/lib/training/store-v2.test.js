import { afterEach, expect, test, vi } from 'vitest'
import { getDocFromCache, writeBatch } from 'firebase/firestore'
import { commitV2Writes, readSessionV2 } from '@/lib/jf07-firestore'
import { commitFinishedSession, createSessionDoc, getSession } from './store'

vi.mock('firebase/firestore', { spy: true })
vi.mock('@/lib/jf07-firestore', { spy: true })
afterEach(() => vi.clearAllMocks())

const sample = {
  programId: 'p', programName: 'P', dayId: 'd', dayName: 'D', status: 'active', startedAt: 1000,
  date: '2026-10-16', retro: false, exercises: [{ itemId: 'i', exerciseId: 'ex', ex: { tracking: 'reps' }, target: { sets: 1, restSec: 0 }, sets: [{ type: 'work', done: false }] }],
  totals: { volumeKg: 0, sets: 0, reps: 0, durationSec: 0 }, prs: [], muscles: [],
}

test('sessão v2 lida recompõe exercícios antes de entregar à tela', async () => {
  vi.mocked(getDocFromCache).mockResolvedValue({ exists: () => true, id: 's1', ref: { path: 'users/ana/sessions/s1' }, data: () => ({ ...sample, exercises: [], exerciseCount: 1, schemaVersion: 2 }) })
  vi.mocked(readSessionV2).mockResolvedValue({ ...sample, schemaVersion: 2 })
  await expect(getSession('ana', 's1')).resolves.toMatchObject({ id: 's1', exercises: [{ itemId: 'i' }] })
  expect(readSessionV2).toHaveBeenCalledOnce()
})

test('criação de sessão v2 grava pai, trava, exercício e série em um lote pequeno', async () => {
  const writes = []
  vi.mocked(writeBatch).mockImplementation(() => ({
    set: (ref, data) => writes.push({ path: ref.path, data }),
    commit: () => Promise.resolve(),
  }))
  await createSessionDoc('ana', 's1', sample)
  expect(writes.map((write) => write.path)).toEqual([
    'users/ana/sessions/s1', 'users/ana/sessionLocks/active',
    'users/ana/sessions/s1/exercises/00', 'users/ana/sessions/s1/exercises/00/sets/00',
  ])
  expect(writes[0].data).toMatchObject({ exercises: [], exerciseCount: 1, schemaVersion: 2 })
})

test('conclusão de sessão v1 converte o pai antes de escrever filhos', async () => {
  vi.mocked(commitV2Writes).mockResolvedValue()
  vi.mocked(writeBatch).mockImplementation(() => ({ update: () => {}, delete: () => {}, set: () => {}, commit: () => Promise.resolve() }))
  await commitFinishedSession('ana', { ...sample, id: 's1', status: 'done', finishedAt: 2000 }, { exerciseStats: {} })
  expect(vi.mocked(commitV2Writes).mock.calls[0][0][0].path).toBe('users/ana/sessions/s1')
})
