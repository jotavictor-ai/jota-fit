import { describe, expect, test } from 'vitest'
import {
  buildJourney,
  canJoinChallenge,
  challengeDates,
  challengeDayNumber,
  challengePhase,
  clubInviteExpiry,
  clubInviteLink,
  clubInviteState,
  computeChallengeBoard,
  computePodium,
  computeRanking,
  countActiveChallenges,
  countUserDays,
  fortalezaMonthRange,
  fortalezaToday,
  fortalezaWeekRange,
  isRecentFortalezaDate,
  nextMonday,
  pickHighlightChallenge,
  validateChallengeTitle,
  validateClubName,
} from './model.js'

describe('datas no fuso de Fortaleza', () => {
  test('vira o dia no fuso America/Fortaleza (UTC-3), não em UTC', () => {
    // 2026-12-19 02:30 UTC ainda é 2026-12-18 23:30 em Fortaleza
    expect(fortalezaToday(Date.UTC(2026, 11, 19, 2, 30, 0))).toBe('2026-12-18')
    // 2026-12-19 03:00 UTC já é 2026-12-19 00:00 em Fortaleza
    expect(fortalezaToday(Date.UTC(2026, 11, 19, 3, 0, 0))).toBe('2026-12-19')
  })

  test('semana vai de segunda a domingo e mês vai do dia 1 ao último dia', () => {
    // 2026-12-18 é sexta-feira
    const week = fortalezaWeekRange('2026-12-18')
    expect(week.start).toBe('2026-12-14')
    expect(week.end).toBe('2026-12-20')
    expect(week.days).toHaveLength(7)

    // Domingo mantém a mesma semana
    expect(fortalezaWeekRange('2026-12-20').start).toBe('2026-12-14')
    // Segunda inicia nova semana
    expect(fortalezaWeekRange('2026-12-21').start).toBe('2026-12-21')

    expect(fortalezaMonthRange('2026-12-18')).toEqual({ month: '2026-12', start: '2026-12-01', end: '2026-12-31' })
    expect(fortalezaMonthRange('2028-02-10')).toEqual({ month: '2028-02', start: '2028-02-01', end: '2028-02-29' })
  })

  test('próxima segunda e janela recente (hoje ou ontem)', () => {
    expect(nextMonday('2026-12-18')).toBe('2026-12-21') // sexta -> segunda
    expect(nextMonday('2026-12-20')).toBe('2026-12-21') // domingo -> amanhã
    expect(nextMonday('2026-12-21')).toBe('2026-12-28') // segunda -> próxima segunda (+7)

    expect(isRecentFortalezaDate('2026-12-18', '2026-12-18')).toBe(true)
    expect(isRecentFortalezaDate('2026-12-17', '2026-12-18')).toBe(true)
    expect(isRecentFortalezaDate('2026-12-16', '2026-12-18')).toBe(false)
    expect(isRecentFortalezaDate('2026-12-19', '2026-12-18')).toBe(false)
  })
})

describe('validação e convite da turma', () => {
  test('valida nome da turma e título do desafio', () => {
    expect(validateClubName('A')).toMatch(/pelo menos 2/)
    expect(validateClubName('Turma das 7h')).toBeNull()
    expect(validateClubName('a'.repeat(41))).toMatch(/até 40/)
    expect(validateChallengeTitle('X')).toMatch(/pelo menos 2/)
    expect(validateChallengeTitle('7 dias na pegada')).toBeNull()
    expect(validateChallengeTitle('a'.repeat(61))).toMatch(/até 60/)
  })

  test('link de convite, validade de 30 dias e estados', () => {
    const now = Date.UTC(2026, 11, 18, 12, 0, 0)
    expect(clubInviteLink('https://jota-fit.web.app/', 'abc123')).toBe('https://jota-fit.web.app/comunidade/entrar/abc123')
    expect(clubInviteExpiry(now) - now).toBe(30 * 24 * 60 * 60 * 1000 - 60 * 60 * 1000)

    const open = { status: 'open', expiresAt: now + 1000 }
    expect(clubInviteState(null, { now })).toBe('missing')
    expect(clubInviteState(open, { isMember: true, now })).toBe('member')
    expect(clubInviteState({ ...open, status: 'revoked' }, { now })).toBe('revoked')
    expect(clubInviteState({ ...open, expiresAt: now - 1 }, { now })).toBe('expired')
    expect(clubInviteState(open, { now })).toBe('open')
  })
})

describe('ranking de dias com desempate e privacidade', () => {
  const members = [
    { uid: 'ana', name: 'Ana Souza', photoURL: null, role: 'membro', showInRanking: true },
    { uid: 'bruno', name: 'Bruno Lima', photoURL: null, role: 'membro', showInRanking: true },
    { uid: 'carla', name: 'Carla Dias', photoURL: null, role: 'membro', showInRanking: true },
    { uid: 'oculto', name: 'Diego Privado', photoURL: null, role: 'membro', showInRanking: false },
    { uid: 'davi', name: 'Davi Zero', photoURL: null, role: 'membro', showInRanking: true },
    { uid: 'amanda', name: 'Amanda Zero', photoURL: null, role: 'membro', showInRanking: true },
  ]

  const presence = [
    // Ana: 2 dias, chegou no 2º dia em 16/12 às 10:00 UTC
    { uid: 'ana', date: '2026-12-14', visible: true, recordedAt: Date.UTC(2026, 11, 14, 11, 0) },
    { uid: 'ana', date: '2026-12-16', visible: true, recordedAt: Date.UTC(2026, 11, 16, 10, 0) },
    // Bruno: 2 dias, chegou no 2º dia em 16/12 às 08:00 UTC -> vence Ana no desempate!
    { uid: 'bruno', date: '2026-12-15', visible: true, recordedAt: Date.UTC(2026, 11, 15, 11, 0) },
    { uid: 'bruno', date: '2026-12-16', visible: true, recordedAt: Date.UTC(2026, 11, 16, 8, 0) },
    // Carla: 3 dias -> 1º lugar (com duplicata no mesmo dia contando 1 vez só)
    { uid: 'carla', date: '2026-12-14', visible: true, recordedAt: Date.UTC(2026, 11, 14, 9, 0) },
    { uid: 'carla', date: '2026-12-14', visible: true, recordedAt: Date.UTC(2026, 11, 14, 19, 0) },
    { uid: 'carla', date: '2026-12-15', visible: true, recordedAt: Date.UTC(2026, 11, 15, 9, 0) },
    { uid: 'carla', date: '2026-12-17', visible: true, recordedAt: Date.UTC(2026, 11, 17, 9, 0) },
    // Dia fora da semana não entra na semana
    { uid: 'carla', date: '2026-12-10', visible: true, recordedAt: Date.UTC(2026, 11, 10, 9, 0) },
    // Diego está fora do ranking (e presença privada)
    { uid: 'oculto', date: '2026-12-15', visible: false, recordedAt: Date.UTC(2026, 11, 15, 7, 0) },
    { uid: 'oculto', date: '2026-12-16', visible: false, recordedAt: Date.UTC(2026, 11, 16, 7, 0) },
  ]

  test('ordena por dias, depois quem chegou primeiro e por fim ordem alfabética; oculta quem está fora', () => {
    const ranking = computeRanking({
      members,
      presence,
      startDate: '2026-12-14',
      endDate: '2026-12-20',
    })
    expect(ranking.map((r) => [r.position, r.uid, r.days])).toEqual([
      [1, 'carla', 3],
      [2, 'bruno', 2],
      [3, 'ana', 2],
      [4, 'amanda', 0],
      [5, 'davi', 0],
    ])
  })

  test('bloqueados somem do ranking e quem não aparece vê apenas a própria contagem', () => {
    const ranking = computeRanking({
      members,
      presence,
      startDate: '2026-12-14',
      endDate: '2026-12-20',
      blockedUids: new Set(['bruno']),
    })
    expect(ranking.map((r) => r.uid)).not.toContain('bruno')
    expect(ranking.find((r) => r.uid === 'ana').position).toBe(2)

    expect(countUserDays(presence, 'oculto', '2026-12-14', '2026-12-20').days).toBe(2)
  })
})

describe('desafio de 7 dias: estado, jornada, pontuação e pódio', () => {
  const dates = challengeDates('2026-12-14')
  const challenge = {
    id: 'ch1',
    title: '7 dias de foco',
    startDate: dates.startDate,
    endDate: dates.endDate, // 2026-12-20
    joinDeadlineDate: dates.joinDeadlineDate, // 2026-12-15
    status: 'ativo',
  }

  test('fases antes, ativo e encerrado (por data e manual) e prazo do 2º dia', () => {
    expect(challengePhase(challenge, '2026-12-13')).toBe('antes')
    expect(challengePhase(challenge, '2026-12-14')).toBe('ativo')
    expect(challengePhase(challenge, '2026-12-20')).toBe('ativo')
    expect(challengePhase(challenge, '2026-12-21')).toBe('encerrado')
    expect(challengePhase({ ...challenge, status: 'encerrado' }, '2026-12-15')).toBe('encerrado')

    expect(canJoinChallenge(challenge, '2026-12-13')).toBe(true)
    expect(canJoinChallenge(challenge, '2026-12-14')).toBe(true)
    expect(canJoinChallenge(challenge, '2026-12-15')).toBe(true)
    expect(canJoinChallenge(challenge, '2026-12-16')).toBe(false)
    expect(canJoinChallenge({ ...challenge, status: 'encerrado' }, '2026-12-14')).toBe(false)

    expect(challengeDayNumber(challenge, '2026-12-13')).toBe(0)
    expect(challengeDayNumber(challenge, '2026-12-14')).toBe(1)
    expect(challengeDayNumber(challenge, '2026-12-16')).toBe(3)
    expect(challengeDayNumber(challenge, '2026-12-20')).toBe(7)
    expect(challengeDayNumber(challenge, '2026-12-25')).toBe(7)
  })

  test('jornada em 7 bolinhas cobre cumprido, hoje, falta e perdido', () => {
    // Estamos no dia 3 (16/12): treinou dia 1 (14/12), perdeu dia 2 (15/12), hoje (16/12) ainda não treinou
    const activeJourney = buildJourney(challenge, ['2026-12-14'], '2026-12-16')
    expect(activeJourney.map((d) => d.state)).toEqual([
      'cumprido', 'perdido', 'hoje', 'falta', 'falta', 'falta', 'falta',
    ])

    // Treinou hoje também
    const doneTodayJourney = buildJourney(challenge, ['2026-12-14', '2026-12-16'], '2026-12-16')
    expect(doneTodayJourney[2].state).toBe('cumprido')

    // Antes de começar: tudo falta
    expect(buildJourney(challenge, [], '2026-12-12').map((d) => d.state)).toEqual([
      'falta', 'falta', 'falta', 'falta', 'falta', 'falta', 'falta',
    ])

    // Encerrado: dias não treinados viram perdido
    expect(buildJourney(challenge, ['2026-12-14', '2026-12-18'], '2026-12-21').map((d) => d.state)).toEqual([
      'cumprido', 'perdido', 'perdido', 'perdido', 'cumprido', 'perdido', 'perdido',
    ])
  })

  test('classificação e pódio respeitam desempate e ignoram quem fez 0 ponto no pódio', () => {
    const entries = [
      { uid: 'joao', name: 'João Victor', photoURL: null },
      { uid: 'ana', name: 'Ana Souza', photoURL: null },
      { uid: 'carla', name: 'Carla Dias', photoURL: null },
      { uid: 'zero', name: 'Zero Pontos', photoURL: null },
    ]
    const presence = [
      // Ana: 4 dias (chegou ao 4º dia dia 18 às 10h)
      ...['2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18'].map((d) => ({
        uid: 'ana', date: d, visible: true, recordedAt: Date.parse(`${d}T10:00:00Z`),
      })),
      // João: 4 dias (chegou ao 4º dia dia 17 às 20h -> chegou antes, 1º lugar!)
      ...['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((d) => ({
        uid: 'joao', date: d, visible: true, recordedAt: Date.parse(`${d}T20:00:00Z`),
      })),
      // Carla: 2 dias
      { uid: 'carla', date: '2026-12-14', visible: true, recordedAt: Date.parse('2026-12-14T08:00:00Z') },
      { uid: 'carla', date: '2026-12-19', visible: true, recordedAt: Date.parse('2026-12-19T08:00:00Z') },
    ]

    const board = computeChallengeBoard({ challenge, entries, presence, todayKey: '2026-12-21' })
    expect(board.map((r) => [r.position, r.uid, r.points])).toEqual([
      [1, 'joao', 4],
      [2, 'ana', 4],
      [3, 'carla', 2],
      [4, 'zero', 0],
    ])

    const podium = computePodium(board)
    expect(podium.first.uid).toBe('joao')
    expect(podium.second.uid).toBe('ana')
    expect(podium.third.uid).toBe('carla')
    expect(podium.rest.map((r) => r.uid)).toEqual(['zero'])

    // Se só 2 pontuaram, 3º lugar fica null (zero pontos não sobe no pódio)
    const twoPodium = computePodium(board.filter((r) => r.uid !== 'carla'))
    expect(twoPodium.third).toBeNull()
    expect(twoPodium.rest.map((r) => r.uid)).toEqual(['zero'])
  })

  test('conta desafios ativos e escolhe destaque certo', () => {
    const pastCh = { id: 'p', startDate: '2026-12-01', endDate: '2026-12-07', status: 'ativo' }
    const nextCh = { id: 'n', startDate: '2026-12-21', endDate: '2026-12-27', status: 'ativo' }
    expect(countActiveChallenges([pastCh, challenge, nextCh], '2026-12-16')).toBe(2)
    expect(pickHighlightChallenge([pastCh, nextCh, challenge], '2026-12-16').id).toBe('ch1')
    expect(pickHighlightChallenge([pastCh, nextCh], '2026-12-16').id).toBe('n')
    expect(pickHighlightChallenge([pastCh], '2026-12-16').id).toBe('p')
  })
})
