import { describe, expect, test, vi } from 'vitest'
import { recordPresence } from './presence.js'

const NOW = Date.UTC(2026, 11, 18, 15, 0, 0) // 2026-12-18 12:00 Fortaleza

function makeDeps(overrides = {}) {
  return {
    now: () => NOW,
    wait: vi.fn(async () => {}),
    isSessionDone: vi.fn(async () => true),
    listMembershipClubIds: vi.fn(async () => ['c1']),
    presenceExists: vi.fn(async () => false),
    readMember: vi.fn(async () => ({ showInRanking: true })),
    findJoinedChallengeForDate: vi.fn(async () => null),
    writePresence: vi.fn(async () => {}),
    ...overrides,
  }
}

const doneSession = { id: 's1', status: 'done', date: '2026-12-18' }

describe('recordPresence', () => {
  test('grava presença visível para quem está no ranking e privada para quem não está nem em desafio', async () => {
    const writes = []
    const deps = makeDeps({
      listMembershipClubIds: vi.fn(async () => ['c-rank', 'c-priv', 'c-chal']),
      readMember: vi.fn(async (clubId) => ({ showInRanking: clubId === 'c-rank' })),
      findJoinedChallengeForDate: vi.fn(async (clubId) => (clubId === 'c-chal' ? 'ch-7' : null)),
      writePresence: vi.fn(async (clubId, date, uid, payload) => {
        writes.push({ clubId, date, uid, payload })
      }),
    })

    const recorded = await recordPresence('ana', doneSession, deps)
    expect(recorded).toEqual(['c-rank', 'c-priv', 'c-chal'])
    expect(writes).toEqual([
      {
        clubId: 'c-rank',
        date: '2026-12-18',
        uid: 'ana',
        payload: { uid: 'ana', date: '2026-12-18', sessionId: 's1', visible: true, visibleChallengeId: null },
      },
      {
        clubId: 'c-priv',
        date: '2026-12-18',
        uid: 'ana',
        payload: { uid: 'ana', date: '2026-12-18', sessionId: 's1', visible: false, visibleChallengeId: null },
      },
      {
        clubId: 'c-chal',
        date: '2026-12-18',
        uid: 'ana',
        payload: { uid: 'ana', date: '2026-12-18', sessionId: 's1', visible: true, visibleChallengeId: 'ch-7' },
      },
    ])
  })

  test('não sobrescreve presença já gravada no mesmo dia e ignora data fora da janela hoje/ontem', async () => {
    const depsExists = makeDeps({ presenceExists: vi.fn(async () => true) })
    expect(await recordPresence('ana', doneSession, depsExists)).toEqual([])
    expect(depsExists.writePresence).not.toHaveBeenCalled()

    const depsOld = makeDeps()
    expect(await recordPresence('ana', { ...doneSession, date: '2026-12-15' }, depsOld)).toBeNull()
    expect(depsOld.listMembershipClubIds).not.toHaveBeenCalled()
  })

  test('tenta de novo se permission-denied vier da corrida com o commit da sessão', async () => {
    let calls = 0
    const deps = makeDeps({
      writePresence: vi.fn(async () => {
        calls += 1
        if (calls === 1) {
          const err = new Error('denied')
          err.code = 'permission-denied'
          throw err
        }
      }),
    })

    const recorded = await recordPresence('ana', doneSession, deps)
    expect(recorded).toEqual(['c1'])
    expect(calls).toBe(2)
  })

  test('nunca lança erro mesmo quando listagem ou gravação falham (não derruba finishWorkout)', async () => {
    const failingList = makeDeps({
      listMembershipClubIds: vi.fn(async () => {
        throw new Error('sem rede')
      }),
    })
    await expect(recordPresence('ana', doneSession, failingList)).resolves.toBeNull()

    const failingWrite = makeDeps({
      writePresence: vi.fn(async () => {
        throw new Error('falha fatal')
      }),
    })
    await expect(recordPresence('ana', doneSession, failingWrite)).resolves.toEqual([])
  })
})

describe('finishWorkout isolado de falhas em recordPresence', () => {
  test('erro em recordPresence não quebra nem rejeita finishWorkout', async () => {
    vi.resetModules()
    vi.doMock('@/lib/firebase', () => ({ db: {} }))
    vi.doMock('@/lib/turma/presence', () => ({
      recordPresence: vi.fn(() => Promise.reject(new Error('falha na turma'))),
    }))
    vi.doMock('@/lib/training/pending', () => ({
      addPending: vi.fn(),
      readPending: vi.fn(() => []),
      removePending: vi.fn(),
    }))
    vi.doMock('@/lib/training/store', () => ({
      commitDeletedSession: vi.fn(),
      commitFinishedSession: vi.fn(async () => {}),
      commitRepair: vi.fn(),
      getExerciseStatsFresh: vi.fn(async () => null),
      getFromServer: vi.fn(),
      getRecalcContext: vi.fn(),
      getReportsStatsFresh: vi.fn(async () => null),
      getTrainingStatsFresh: vi.fn(async () => null),
    }))

    const { finishWorkout } = await import('@/lib/training/service')
    const result = await finishWorkout(
      'ana',
      {
        id: 's-ok',
        programId: 'p1',
        programName: 'Força',
        dayId: 'd1',
        dayName: 'Treino A',
        status: 'active',
        startedAt: NOW - 1800_000,
        date: '2026-12-18',
        retro: false,
        exercises: [],
        totals: { volumeKg: 0, sets: 0, reps: 0, durationSec: 0 },
        prs: [],
        muscles: [],
      },
      { durationSec: 1800, note: '', programDays: 3, now: NOW },
    )
    expect(result.session.status).toBe('done')
    expect(result.session.id).toBe('s-ok')
    await expect(result.commit).resolves.toBeUndefined()
    // Dá um ciclo de microtasks para garantir que a rejeição de recordPresence foi tratada sem unhandledRejection
    await new Promise((resolve) => setTimeout(resolve, 10))
    vi.resetModules()
  })
})
