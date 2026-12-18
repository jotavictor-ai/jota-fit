import { describe, expect, test } from 'vitest'
import { resolveTodayTurmaCard } from './today-card.js'

const TODAY = '2026-12-16'
const membership = { clubId: 'c1', clubName: 'Turma das 7h', role: 'membro' }
const activeChallenge = {
  id: 'ch1',
  title: 'Semana sem falhar',
  startDate: '2026-12-14',
  endDate: '2026-12-20',
  joinDeadlineDate: '2026-12-15',
  status: 'ativo',
}

describe('resolveTodayTurmaCard', () => {
  test('pessoa em desafio ativo vê dia X de 7, estado de hoje e posição', () => {
    const view = resolveTodayTurmaCard({
      role: 'aluno',
      memberships: [membership],
      member: { uid: 'ana', showInRanking: true },
      activeChallenge,
      challengeBoard: [
        { uid: 'ana', points: 3, position: 1, trainedToday: true, journey: [] },
      ],
      uid: 'ana',
      todayKey: TODAY,
    })
    expect(view).toMatchObject({
      kind: 'challenge',
      clubId: 'c1',
      challengeId: 'ch1',
      dayNumber: 3,
      points: 3,
      position: 1,
      trainedToday: true,
    })
  })

  test('pessoa em turma sem desafio vê dias da semana e posição só quando aparece no ranking', () => {
    const withRank = resolveTodayTurmaCard({
      role: 'aluno',
      memberships: [membership],
      member: { uid: 'ana', showInRanking: true },
      ranking: [{ uid: 'joao', days: 4, position: 1 }, { uid: 'ana', days: 2, position: 2 }],
      ownWeekDays: 2,
      uid: 'ana',
      todayKey: TODAY,
    })
    expect(withRank).toMatchObject({
      kind: 'club',
      weekDays: 2,
      showInRanking: true,
      position: 2,
    })

    const privateUser = resolveTodayTurmaCard({
      role: 'aluno',
      memberships: [membership],
      member: { uid: 'beto', showInRanking: false },
      ranking: [{ uid: 'joao', days: 4, position: 1 }],
      ownWeekDays: 3,
      uid: 'beto',
      todayKey: TODAY,
    })
    expect(privateUser).toMatchObject({
      kind: 'club',
      weekDays: 3,
      showInRanking: false,
      position: null,
    })
  })

  test('personal sem turma vê convite discreto; aluno sem turma não vê nada', () => {
    expect(resolveTodayTurmaCard({ role: 'personal', memberships: [], uid: 'joao', todayKey: TODAY })).toEqual({
      kind: 'create-club',
    })
    expect(resolveTodayTurmaCard({ role: 'aluno', memberships: [], uid: 'beto', todayKey: TODAY })).toEqual({
      kind: 'none',
    })
  })
})
