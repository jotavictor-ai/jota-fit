import { QueryClient } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { addPending, readPending } from '@/lib/training/pending'
import { trainingKeys } from './queries'
import { reconcileLateSessionWrite } from './late-write'

const uid = 'ana'
const denied = Object.assign(new Error('recusado'), { code: 'permission-denied' })
const active = { id: 'sessao-1', dayId: 'dia-1', status: 'active' }
const done = { ...active, status: 'done' }

test.each([
  ['finish', null, done, active],
  ['discard', null, active, active],
  ['edit', null, { ...done, note: 'edição recusada' }, done],
  ['delete', null, undefined, done],
])('recusa tardia de %s restaura sessão e invalida resumos', (operation, cachedActive, cachedSession, before) => {
  const client = new QueryClient()
  const activeKey = trainingKeys.activeSession(uid)
  const sessionKey = trainingKeys.session(uid, active.id)
  client.setQueryData(activeKey, cachedActive)
  if (cachedSession) client.setQueryData(sessionKey, cachedSession)
  client.setQueryData(trainingKeys.stats(uid), { totalSessions: 99 })
  client.setQueryData(trainingKeys.reports(uid), { totalSessions: 99 })
  client.setQueryData(trainingKeys.exerciseStats(uid, 'supino'), { count: 99 })
  client.setQueryData(trainingKeys.history(uid), { pages: [] })
  client.setQueryData(trainingKeys.writeStatus(uid, active.id), 'queued')
  try {
    reconcileLateSessionWrite({ queryClient: client, uid, sessionId: active.id, operation, before, error: denied })
    expect(client.getQueryData(sessionKey)).toEqual(before)
    if (operation === 'finish' || operation === 'discard') expect(client.getQueryData(activeKey)).toEqual(active)
    expect(client.getQueryState(trainingKeys.stats(uid)).isInvalidated).toBe(true)
    expect(client.getQueryState(trainingKeys.reports(uid)).isInvalidated).toBe(true)
    expect(client.getQueryState(trainingKeys.exerciseStats(uid, 'supino')).isInvalidated).toBe(true)
    expect(client.getQueryState(trainingKeys.history(uid)).isInvalidated).toBe(true)
    expect(client.getQueryData(trainingKeys.writeIssue(uid))).toMatchObject({ sessionId: active.id, operation })
    expect(client.getQueryData(trainingKeys.writeStatus(uid, active.id))).toBe('rejected')
  } finally {
    client.clear()
  }
})

test('conclusão recusada não deixa resumo pendente para reparo futuro', () => {
  const memory = new Map()
  const storage = { getItem: (key) => memory.get(key), setItem: (key, value) => memory.set(key, value), removeItem: (key) => memory.delete(key) }
  vi.stubGlobal('localStorage', storage)
  const client = new QueryClient()
  try {
    addPending(uid, { sessionId: active.id, exerciseIds: ['supino'], training: true, reports: true })
    reconcileLateSessionWrite({ queryClient: client, uid, sessionId: active.id, operation: 'finish', before: active, error: denied })
    expect(readPending(uid)).toEqual([])
  } finally {
    client.clear()
    vi.unstubAllGlobals()
  }
})

test('recusa tardia restaura imediatamente resumos otimistas anteriores', () => {
  const client = new QueryClient()
  const previous = { training: { totalSessions: 1 }, reports: { totalSessions: 1 }, exercises: { supino: { count: 1 } } }
  const optimistic = { training: { totalSessions: 2 }, reports: { totalSessions: 2 }, exercises: { supino: { count: 2 } } }
  client.setQueryData(trainingKeys.stats(uid), optimistic.training)
  client.setQueryData(trainingKeys.reports(uid), optimistic.reports)
  client.setQueryData(trainingKeys.exerciseStats(uid, 'supino'), optimistic.exercises.supino)
  try {
    reconcileLateSessionWrite({ queryClient: client, uid, sessionId: active.id, operation: 'finish', before: active, previous, optimistic, error: denied })
    expect(client.getQueryData(trainingKeys.stats(uid))).toEqual(previous.training)
    expect(client.getQueryData(trainingKeys.reports(uid))).toEqual(previous.reports)
    expect(client.getQueryData(trainingKeys.exerciseStats(uid, 'supino'))).toEqual(previous.exercises.supino)
  } finally {
    client.clear()
  }
})
