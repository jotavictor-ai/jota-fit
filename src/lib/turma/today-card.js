// Escolha do estado do card TodayTurmaCard (função pura para manter a lógica simples e testável).
import { canJoinChallenge, challengeDayNumber, challengePhase } from './model'

// Prioridade (contrato do TASK):
// 1. Pessoa num desafio ativo -> dia X de 7, se hoje já está cumprido, posição.
// 2. Pessoa em turma sem desafio ativo -> dias da semana e posição (se aparece no ranking).
// 3. Personal sem turma -> convite discreto "Crie a turma dos seus alunos".
// 4. Resto (aluno sem turma ou sem dados prontos) -> nada (não incomodar).
export function resolveTodayTurmaCard({
  role,
  memberships,
  primaryClub,
  member,
  ranking = [],
  ownWeekDays = 0,
  activeChallenge = null,
  challengeBoard = [],
  uid,
  todayKey,
}) {
  if (!Array.isArray(memberships)) return { kind: 'none' }

  if (memberships.length === 0) {
    return role === 'personal' ? { kind: 'create-club' } : { kind: 'none' }
  }

  const club = primaryClub ?? memberships[0]
  const clubId = club.clubId ?? club.id
  const clubName = club.clubName ?? club.name ?? 'Turma'

  if (activeChallenge && challengePhase(activeChallenge, todayKey) === 'ativo') {
    const myRow = challengeBoard.find((row) => row.uid === uid)
    if (myRow) {
      return {
        kind: 'challenge',
        clubId,
        clubName,
        challengeId: activeChallenge.id,
        title: activeChallenge.title,
        dayNumber: challengeDayNumber(activeChallenge, todayKey),
        points: myRow.points,
        position: myRow.position,
        trainedToday: myRow.trainedToday,
        journey: myRow.journey,
      }
    }
  }

  const showInRanking = Boolean(member?.showInRanking)
  const myRank = showInRanking ? ranking.find((row) => row.uid === uid) : null
  const openChallenge =
    activeChallenge &&
    challengePhase(activeChallenge, todayKey) !== 'encerrado' &&
    canJoinChallenge(activeChallenge, todayKey)
      ? { id: activeChallenge.id, title: activeChallenge.title }
      : null

  return {
    kind: 'club',
    clubId,
    clubName,
    weekDays: myRank ? myRank.days : ownWeekDays,
    showInRanking,
    position: myRank?.position ?? null,
    openChallenge,
  }
}
