// Funções puras da frente TURMA: datas no fuso de Fortaleza, validação, convite, ranking e desafio de 7 dias.
import { isExpired, toMillis } from '@/lib/invite-model'
import {
  addDays,
  daysBetween,
  isDateKey,
  lastDayOfMonth,
  localDateKey,
  monthKey,
  weekDays,
  weekdayIndex,
  weekStart,
} from '@/lib/training/dates'

export const FORTALEZA_TZ = 'America/Fortaleza'
export const CLUB_NAME_MIN = 2
export const CLUB_NAME_MAX = 40
export const CHALLENGE_TITLE_MIN = 2
export const CHALLENGE_TITLE_MAX = 60
export const CLUB_INVITE_DAYS = 30
export const CHALLENGE_DURATION_DAYS = 7

const DAY_MS = 24 * 60 * 60 * 1000
const CLOCK_MARGIN_MS = 60 * 60 * 1000

// ---------- texto e validação ----------

export function cleanLabel(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

export function validateClubName(value) {
  const clean = cleanLabel(value)
  if (clean.length < CLUB_NAME_MIN) return `Use pelo menos ${CLUB_NAME_MIN} caracteres no nome da turma.`
  if (clean.length > CLUB_NAME_MAX) return `Use até ${CLUB_NAME_MAX} caracteres no nome da turma.`
  return null
}

export function validateChallengeTitle(value) {
  const clean = cleanLabel(value)
  if (clean.length < CHALLENGE_TITLE_MIN) return `Use pelo menos ${CHALLENGE_TITLE_MIN} caracteres no título.`
  if (clean.length > CHALLENGE_TITLE_MAX) return `Use até ${CHALLENGE_TITLE_MAX} caracteres no título.`
  return null
}

export function membershipId(uid, clubId) {
  return `${uid}_${clubId}`
}

export function presenceId(date, uid) {
  return `${date}_${uid}`
}

export function clubInviteLink(origin, token) {
  return `${origin.replace(/\/+$/, '')}/comunidade/entrar/${token}`
}

export function clubInviteExpiry(nowMs) {
  return nowMs + CLUB_INVITE_DAYS * DAY_MS - CLOCK_MARGIN_MS
}

// Estado do link de convite da turma: missing | member | revoked | expired | open
export function clubInviteState(invite, { isMember = false, now = Date.now() } = {}) {
  if (!invite) return 'missing'
  if (isMember) return 'member'
  if (invite.status === 'revoked') return 'revoked'
  if (invite.status !== 'open' || isExpired(invite, now)) return 'expired'
  return 'open'
}

// ---------- datas em Fortaleza ----------

export function fortalezaToday(now = Date.now()) {
  return localDateKey(now, FORTALEZA_TZ)
}

export function isRecentFortalezaDate(dateKey, todayKey) {
  if (!isDateKey(dateKey) || !isDateKey(todayKey)) return false
  const diff = daysBetween(dateKey, todayKey)
  return diff === 0 || diff === 1
}

// Segunda a domingo da semana em Fortaleza.
export function fortalezaWeekRange(todayKey) {
  const start = weekStart(todayKey)
  const end = addDays(start, 6)
  return { start, end, days: weekDays(todayKey) }
}

// Primeiro ao último dia do mês em Fortaleza.
export function fortalezaMonthRange(todayKey) {
  const month = monthKey(todayKey)
  return { month, start: `${month}-01`, end: lastDayOfMonth(month) }
}

// Próxima segunda-feira estritamente depois de `todayKey` (se hoje já for segunda, daqui a 7 dias).
export function nextMonday(todayKey) {
  const index = weekdayIndex(todayKey) // 0 = seg ... 6 = dom
  return addDays(todayKey, index === 0 ? 7 : 7 - index)
}

export function challengeDates(startDate) {
  const days = Array.from({ length: CHALLENGE_DURATION_DAYS }, (_, index) => addDays(startDate, index))
  return {
    startDate,
    endDate: days[CHALLENGE_DURATION_DAYS - 1],
    joinDeadlineDate: addDays(startDate, 1),
    days,
  }
}

// ---------- ranking ----------

function compareByName(a, b) {
  const diff = (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR', { sensitivity: 'base' })
  if (diff !== 0) return diff
  return (a.uid ?? '').localeCompare(b.uid ?? '')
}

// Desempate: mais dias/pontos; quem chegou primeiro a esse número (menor lastCountedAt); ordem alfabética.
function compareStanding(a, b, scoreKey) {
  if (b[scoreKey] !== a[scoreKey]) return b[scoreKey] - a[scoreKey]
  if (a[scoreKey] > 0 && a.lastCountedAt !== b.lastCountedAt) {
    return a.lastCountedAt - b.lastCountedAt
  }
  return compareByName(a, b)
}

function summarizePresenceByUser(presence, startDate, endDate, { includeDoc }) {
  // uid -> Map(date -> earliest recordedAtMs)
  const byUser = new Map()
  for (const item of presence ?? []) {
    if (!item?.uid || !item?.date) continue
    if (item.date < startDate || item.date > endDate) continue
    if (!includeDoc(item)) continue
    let dateMap = byUser.get(item.uid)
    if (!dateMap) {
      dateMap = new Map()
      byUser.set(item.uid, dateMap)
    }
    const stamp = toMillis(item.recordedAt) ?? Number.MAX_SAFE_INTEGER
    const prev = dateMap.get(item.date)
    if (prev === undefined || stamp < prev) dateMap.set(item.date, stamp)
  }
  return byUser
}

function statsFromDateMap(dateMap) {
  if (!dateMap || dateMap.size === 0) {
    return { days: 0, dates: [], lastCountedAt: Infinity }
  }
  const dates = [...dateMap.keys()].sort()
  let lastCountedAt = -Infinity
  for (const stamp of dateMap.values()) {
    if (stamp > lastCountedAt) lastCountedAt = stamp
  }
  return { days: dates.length, dates, lastCountedAt }
}

export function countUserDays(presence, uid, startDate, endDate) {
  const byUser = summarizePresenceByUser(presence, startDate, endDate, {
    includeDoc: (doc) => doc.uid === uid,
  })
  return statsFromDateMap(byUser.get(uid))
}

export function computeRanking({ members, presence, startDate, endDate, blockedUids = new Set() }) {
  const blocked = blockedUids instanceof Set ? blockedUids : new Set(blockedUids)
  const eligible = (members ?? []).filter((m) => m?.showInRanking === true && !blocked.has(m.uid))
  const eligibleIds = new Set(eligible.map((m) => m.uid))

  const byUser = summarizePresenceByUser(presence, startDate, endDate, {
    includeDoc: (doc) => doc.visible === true && eligibleIds.has(doc.uid),
  })

  const rows = eligible.map((member) => {
    const stats = statsFromDateMap(byUser.get(member.uid))
    return {
      uid: member.uid,
      name: member.name,
      photoURL: member.photoURL ?? null,
      role: member.role ?? 'membro',
      days: stats.days,
      dates: stats.dates,
      lastCountedAt: stats.lastCountedAt,
    }
  })

  rows.sort((a, b) => compareStanding(a, b, 'days'))
  return rows.map((row, index) => ({ ...row, position: index + 1 }))
}

// ---------- desafio de 7 dias ----------

// antes | ativo | encerrado (encerramento automático após o fim do 7º dia em Fortaleza).
export function challengePhase(challenge, todayKey) {
  if (!challenge) return 'encerrado'
  if (challenge.status === 'encerrado') return 'encerrado'
  if (todayKey < challenge.startDate) return 'antes'
  if (todayKey > challenge.endDate) return 'encerrado'
  return 'ativo'
}

export function canJoinChallenge(challenge, todayKey) {
  if (!challenge || challenge.status !== 'ativo') return false
  const deadline = challenge.joinDeadlineDate ?? addDays(challenge.startDate, 1)
  return todayKey <= deadline
}

export function challengeDayNumber(challenge, todayKey) {
  if (!challenge) return 0
  if (todayKey < challenge.startDate) return 0
  if (todayKey > challenge.endDate) return CHALLENGE_DURATION_DAYS
  return Math.min(CHALLENGE_DURATION_DAYS, Math.max(1, daysBetween(challenge.startDate, todayKey) + 1))
}

// 7 bolinhas: cumprido | hoje | falta | perdido
export function buildJourney(challenge, trainedDates, todayKey) {
  const trained = trainedDates instanceof Set ? trainedDates : new Set(trainedDates ?? [])
  const phase = challengePhase(challenge, todayKey)
  const { days } = challengeDates(challenge.startDate)
  return days.map((date, index) => {
    let state
    if (trained.has(date)) state = 'cumprido'
    else if (phase === 'ativo' && date === todayKey) state = 'hoje'
    else if (phase === 'encerrado' || date < todayKey) state = 'perdido'
    else state = 'falta'
    return { day: index + 1, date, state }
  })
}

export function computeChallengeBoard({
  challenge,
  entries,
  presence,
  todayKey,
  blockedUids = new Set(),
  viewerUid = null,
}) {
  if (!challenge) return []
  const blocked = blockedUids instanceof Set ? blockedUids : new Set(blockedUids)
  const participants = (entries ?? []).filter((entry) => entry?.uid && !blocked.has(entry.uid))
  const participantIds = new Set(participants.map((entry) => entry.uid))

  const byUser = summarizePresenceByUser(presence, challenge.startDate, challenge.endDate, {
    includeDoc: (doc) => participantIds.has(doc.uid) && (doc.visible === true || (viewerUid && doc.uid === viewerUid)),
  })

  const rows = participants.map((entry) => {
    const stats = statsFromDateMap(byUser.get(entry.uid))
    const points = Math.min(CHALLENGE_DURATION_DAYS, stats.days)
    const trainedSet = new Set(stats.dates)
    return {
      uid: entry.uid,
      name: entry.name,
      photoURL: entry.photoURL ?? null,
      points,
      dates: stats.dates,
      trainedToday: trainedSet.has(todayKey),
      journey: buildJourney(challenge, trainedSet, todayKey),
      lastCountedAt: stats.lastCountedAt,
    }
  })

  rows.sort((a, b) => compareStanding(a, b, 'points'))
  return rows.map((row, index) => ({ ...row, position: index + 1 }))
}

export function computePodium(board) {
  const winners = (board ?? []).filter((row) => row.points > 0).slice(0, 3)
  const winnerIds = new Set(winners.map((row) => row.uid))
  return {
    first: winners[0] ?? null,
    second: winners[1] ?? null,
    third: winners[2] ?? null,
    winners,
    rest: (board ?? []).filter((row) => !winnerIds.has(row.uid)),
  }
}

export function countActiveChallenges(challenges, todayKey) {
  return (challenges ?? []).filter((challenge) => challengePhase(challenge, todayKey) !== 'encerrado').length
}

export function pickHighlightChallenge(challenges, todayKey) {
  const list = [...(challenges ?? [])]
  if (!list.length) return null
  const active = list.find((c) => challengePhase(c, todayKey) === 'ativo')
  if (active) return active
  const upcoming = list
    .filter((c) => challengePhase(c, todayKey) === 'antes')
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  if (upcoming) return upcoming
  return list.sort((a, b) => b.startDate.localeCompare(a.startDate))[0]
}
