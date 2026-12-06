import { afterEach, expect, test, vi } from 'vitest'
import { getDocsFromServer, getDocFromServer } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { readProgramV2, readSessionV2 } from '@/lib/jf07-firestore'
import { rebuildStats } from '../reports/rebuild.js'
import { reconcileServerStats } from './server-reconcile.js'

vi.mock('firebase/firestore', { spy: true })
vi.mock('@/lib/jf07-firestore', { spy: true })
vi.mock('../reports/rebuild.js', () => ({ rebuildStats: vi.fn(() => ({ training: null, reports: null, sessions: 0 })), sameDoc: vi.fn(() => true) }))
afterEach(() => vi.clearAllMocks())

test('reconciliação usa filhos v2 antes de recalcular resumos', async () => {
  vi.mocked(getDocsFromServer)
    .mockResolvedValueOnce({ docs: [{ id: 's1', ref: { path: 'users/ana/sessions/s1' }, data: () => ({ schemaVersion: 2, exercises: [], startedAt: { toMillis: () => 1000 } }) }] })
    .mockResolvedValueOnce({ docs: [{ id: 'p1', ref: { path: 'users/ana/programs/p1' }, data: () => ({ schemaVersion: 2, days: [] }) }] })
  vi.mocked(getDocFromServer).mockResolvedValue({ exists: () => false, data: () => undefined })
  vi.mocked(readSessionV2).mockResolvedValue({ schemaVersion: 2, exercises: [{ itemId: 'i' }], startedAt: { toMillis: () => 1000 } })
  vi.mocked(readProgramV2).mockResolvedValue({ schemaVersion: 2, days: [{ id: 'd' }] })
  await reconcileServerStats(db, 'ana')
  expect(rebuildStats).toHaveBeenCalledWith(expect.objectContaining({
    sessions: [expect.objectContaining({ exercises: [{ itemId: 'i' }] })],
    programs: [expect.objectContaining({ days: [{ id: 'd' }] })],
  }))
})
