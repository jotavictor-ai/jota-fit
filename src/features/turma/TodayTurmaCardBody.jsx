import { useMemo } from 'react'
import { Link } from 'react-router'
import { Check, ChevronRight, Trophy, UsersRound } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthProvider'
import { useMyBlocks } from '@/lib/social/shared'
import {
  challengePhase,
  computeChallengeBoard,
  computeRanking,
  countUserDays,
  fortalezaToday,
  fortalezaWeekRange,
  pickHighlightChallenge,
} from '@/lib/turma/model'
import { resolveTodayTurmaCard } from '@/lib/turma/today-card'
import { JourneyDots } from './JourneyDots'
import {
  useChallengeEntries,
  useClubChallenges,
  useClubMembers,
  useMyMemberships,
  useOwnPresence,
  useVisiblePresence,
} from './queries'

export default function TodayTurmaCardBody({ uid }) {
  const { role } = useAuth()
  const today = fortalezaToday()
  const week = useMemo(() => fortalezaWeekRange(today), [today])

  const membershipsQuery = useMyMemberships(uid)
  const memberships = membershipsQuery.data
  const primary = memberships?.[0] ?? null
  const clubId = primary?.clubId ?? null

  const membersQuery = useClubMembers(clubId, Boolean(clubId))
  const challengesQuery = useClubChallenges(clubId, Boolean(clubId))
  const blocksQuery = useMyBlocks(uid)

  const highlight = useMemo(
    () => pickHighlightChallenge(challengesQuery.data ?? [], today),
    [challengesQuery.data, today],
  )
  const isActiveHighlight = Boolean(highlight && challengePhase(highlight, today) === 'ativo')

  const entriesQuery = useChallengeEntries(clubId, highlight?.id, Boolean(clubId && isActiveHighlight))

  // Um único intervalo que cobre a semana atual e o desafio ativo (se houver), evitando leituras extras.
  const presenceStart =
    isActiveHighlight && highlight.startDate < week.start ? highlight.startDate : week.start
  const presenceEnd =
    isActiveHighlight && highlight.endDate > week.end ? highlight.endDate : week.end

  const visiblePresenceQuery = useVisiblePresence(clubId, presenceStart, presenceEnd, Boolean(clubId))
  const ownPresenceQuery = useOwnPresence(clubId, uid, presenceStart, presenceEnd, Boolean(clubId))

  const combinedPresence = useMemo(() => {
    const map = new Map()
    for (const item of visiblePresenceQuery.data ?? []) map.set(item.id, item)
    for (const item of ownPresenceQuery.data ?? []) map.set(item.id, item)
    return [...map.values()]
  }, [visiblePresenceQuery.data, ownPresenceQuery.data])

  const blockedUids = useMemo(() => blocksQuery.data ?? new Set(), [blocksQuery.data])
  const members = useMemo(() => membersQuery.data ?? [], [membersQuery.data])
  const myMember = members.find((m) => m.uid === uid)

  const ranking = useMemo(
    () =>
      computeRanking({
        members,
        presence: visiblePresenceQuery.data ?? [],
        startDate: week.start,
        endDate: week.end,
        blockedUids,
      }),
    [members, visiblePresenceQuery.data, week.start, week.end, blockedUids],
  )

  const ownWeekDays = useMemo(
    () => countUserDays(ownPresenceQuery.data ?? [], uid, week.start, week.end).days,
    [ownPresenceQuery.data, uid, week.start, week.end],
  )

  const challengeBoard = useMemo(
    () =>
      isActiveHighlight
        ? computeChallengeBoard({
            challenge: highlight,
            entries: entriesQuery.data ?? [],
            presence: combinedPresence,
            todayKey: today,
            blockedUids,
            viewerUid: uid,
          })
        : [],
    [isActiveHighlight, highlight, entriesQuery.data, combinedPresence, today, blockedUids, uid],
  )

  // Erro ou carregando no Hoje: nunca incomoda nem atrapalha o treino do dia.
  if (membershipsQuery.isPending || membershipsQuery.isError) return null
  if (clubId && (membersQuery.isPending || challengesQuery.isPending)) return null
  if (clubId && isActiveHighlight && entriesQuery.isPending) return null

  const view = resolveTodayTurmaCard({
    role,
    memberships,
    primaryClub: primary,
    member: myMember,
    ranking,
    ownWeekDays,
    activeChallenge: highlight,
    challengeBoard,
    uid,
    todayKey: today,
  })

  if (view.kind === 'none') return null

  if (view.kind === 'create-club') {
    return (
      <section aria-labelledby="hoje-turma" className="mb-8">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="hoje-turma" className="jf-display text-[1.75rem]">
            Turma
          </h2>
        </div>
        <Link
          to="/comunidade/turma"
          className="jf-surface jf-press flex min-h-[4.5rem] items-center gap-3.5 rounded-3xl px-5 py-4 hover:bg-card-raised focus-visible:outline-offset-2"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/[0.12] text-primary">
            <UsersRound className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold leading-snug">Crie a turma dos seus alunos</span>
            <span className="mt-0.5 block text-[13px] text-muted-foreground">
              Ranking opcional por dias e desafios de 7 dias.
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      </section>
    )
  }

  if (view.kind === 'challenge') {
    return (
      <section aria-labelledby="hoje-turma" className="mb-8">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="hoje-turma" className="jf-display text-[1.75rem]">
            Turma
          </h2>
          <Link
            to={`/comunidade/turma/${view.clubId}/desafio/${view.challengeId}`}
            className="-my-3 inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Abrir desafio
          </Link>
        </div>
        <Link
          to={`/comunidade/turma/${view.clubId}/desafio/${view.challengeId}`}
          className="jf-surface jf-press block rounded-3xl p-5 hover:bg-card-raised focus-visible:outline-offset-2"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-6 items-center gap-1 rounded-full bg-primary/[0.14] px-2.5 text-xs font-semibold text-primary">
                  <Trophy className="size-3.5" aria-hidden="true" />
                  Dia {view.dayNumber} de 7
                </span>
                {view.trainedToday ? (
                  <span className="inline-flex h-6 items-center gap-1 rounded-full bg-accent/15 px-2.5 text-xs font-semibold text-accent">
                    <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                    Dia cumprido
                  </span>
                ) : (
                  <span className="inline-flex h-6 items-center rounded-full bg-secondary px-2.5 text-xs font-medium text-secondary-foreground">
                    Falta hoje
                  </span>
                )}
              </div>
              <p className="mt-2 truncate text-[17px] font-semibold leading-snug">{view.title}</p>
              <p className="text-[13px] text-muted-foreground">{view.clubName}</p>
            </div>
            <div className="shrink-0 text-right">
              <span className="jf-num block text-[1.75rem] leading-none text-primary">{view.position}º</span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                {view.points}/7 {view.points === 1 ? 'dia' : 'dias'}
              </span>
            </div>
          </div>
          <JourneyDots journey={view.journey} size="compact" className="mt-4 border-t border-border/70 pt-3.5" />
        </Link>
      </section>
    )
  }

  return (
    <section aria-labelledby="hoje-turma" className="mb-8">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="hoje-turma" className="jf-display text-[1.75rem]">
          Turma
        </h2>
        <Link
          to={`/comunidade/turma/${view.clubId}`}
          className="-my-3 inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          Abrir turma
        </Link>
      </div>
      <Link
        to={`/comunidade/turma/${view.clubId}`}
        className="jf-surface jf-press flex items-center justify-between gap-4 rounded-3xl px-5 py-4 hover:bg-card-raised focus-visible:outline-offset-2"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-semibold leading-snug">{view.clubName}</p>
          <p className="mt-1 flex items-baseline gap-1.5 text-[14px] text-secondary-foreground">
            <strong className="jf-num text-[1.75rem] leading-none text-primary">{view.weekDays}</strong>
            <span>{view.weekDays === 1 ? 'dia na semana' : 'dias na semana'}</span>
            {view.showInRanking && view.position ? (
              <span className="text-muted-foreground">· {view.position}º no ranking</span>
            ) : !view.showInRanking ? (
              <span className="text-muted-foreground">· só você vê</span>
            ) : null}
          </p>
          {view.openChallenge && (
            <p className="mt-1.5 text-[13px] font-medium text-primary">
              Desafio aberto: {view.openChallenge.title}
            </p>
          )}
        </div>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </section>
  )
}
