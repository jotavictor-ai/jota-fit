import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Dumbbell, Trophy } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { BackLink } from '@/components/BackLink'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Notice } from '@/components/Notice'
import { Spinner, StatusScreen } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { useMyBlocks } from '@/lib/social/shared'
import { formatDayMonth } from '@/lib/training/dates'
import {
  canJoinChallenge,
  challengeDayNumber,
  challengePhase,
  computeChallengeBoard,
  computePodium,
  fortalezaToday,
} from '@/lib/turma/model'
import { closeChallenge, joinChallenge } from '@/lib/turma/service'
import { cn, firstName, plural } from '@/lib/utils'
import { JourneyDots } from './JourneyDots'
import {
  turmaKeys,
  useChallenge,
  useChallengeEntries,
  useClub,
  useClubMembers,
  useOwnPresence,
  useVisiblePresence,
} from './queries'

function PodiumColumn({ row, place, isMe }) {
  const isFirst = place === 1
  const heightClass = isFirst ? 'min-h-[7.5rem]' : place === 2 ? 'min-h-[5.75rem]' : 'min-h-[4.5rem]'

  return (
    <div className="flex min-w-0 flex-1 flex-col items-center">
      <div className="flex flex-col items-center text-center">
        {isFirst && (
          <span className="mb-1.5 grid size-7 place-items-center rounded-full bg-primary/[0.16] text-primary">
            <Trophy className="size-4" strokeWidth={2.2} aria-hidden="true" />
          </span>
        )}
        <Avatar
          name={row.name}
          photoURL={row.photoURL}
          className={cn(
            isFirst
              ? 'size-14 shadow-[0_0_0_2px_hsl(var(--primary))]'
              : 'size-11 shadow-[0_0_0_1px_hsl(0_0%_100%/0.12)]',
          )}
        />
        <p className="mt-2 w-full truncate text-[14px] font-semibold text-foreground">
          {firstName(row.name) || row.name}
        </p>
        {isMe && <span className="text-[11px] font-semibold text-primary">Você</span>}
      </div>

      <div
        className={cn(
          'mt-3 flex w-full flex-col items-center justify-center rounded-2xl px-2 py-3 text-center',
          heightClass,
          isFirst
            ? 'bg-primary/[0.14] shadow-[inset_0_2px_0_hsl(var(--primary)),inset_0_0_0_1px_hsl(var(--primary)/0.25)]'
            : 'bg-secondary/80 shadow-[inset_0_1px_0_hsl(0_0%_100%/0.08)]',
        )}
      >
        <span className={cn('jf-num text-[1.75rem] leading-none', isFirst ? 'text-primary' : 'text-foreground')}>
          {place}º
        </span>
        <span className="jf-num mt-1 text-[1.125rem] leading-none text-secondary-foreground">
          {row.points}/7
        </span>
        <span className="mt-0.5 text-[11px] text-muted-foreground">
          {row.points === 1 ? 'dia' : 'dias'}
        </span>
      </div>
    </div>
  )
}

function PodiumCard({ podium, uid }) {
  const { first, second, third, winners } = podium
  if (winners.length === 0) {
    return (
      <section aria-labelledby="podio-titulo" className="jf-surface-2 rounded-3xl p-5">
        <h2 id="podio-titulo" className="jf-display text-[1.875rem]">
          Resultado final
        </h2>
        <p className="mt-2 text-[15px] text-muted-foreground">
          Ninguém concluiu treino durante os 7 dias deste desafio.
        </p>
      </section>
    )
  }

  // Com 3 vencedores: clássico 2º · 1º · 3º. Com 2 vencedores: 1º à esquerda, 2º à direita.
  const slots =
    winners.length >= 3
      ? [
          { place: 2, row: second },
          { place: 1, row: first },
          { place: 3, row: third },
        ]
      : [
          ...(first ? [{ place: 1, row: first }] : []),
          ...(second ? [{ place: 2, row: second }] : []),
        ]

  return (
    <section
      aria-labelledby="podio-titulo"
      className="jf-surface-2 jf-rise overflow-hidden rounded-3xl p-5 shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.26),var(--elev-2)] sm:p-6"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="podio-titulo" className="jf-display text-[1.875rem]">
          Pódio final
        </h2>
        <span className="text-[13px] text-muted-foreground">Top {winners.length}</span>
      </div>

      <div className="mt-5 flex items-end justify-center gap-2.5 sm:gap-4">
        {slots.map(({ place, row }) => (
          <PodiumColumn key={row.uid} row={row} place={place} isMe={row.uid === uid} />
        ))}
      </div>
    </section>
  )
}

export function ChallengePage() {
  const { clubId, challengeId } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [actionError, setActionError] = useState(null)
  const [flash, setFlash] = useState(() => location.state?.flash ?? null)
  const today = fortalezaToday()

  useEffect(() => {
    if (location.state?.flash) navigate('.', { replace: true, state: null })
  }, [location.state, navigate])

  const clubQuery = useClub(clubId)
  const challengeQuery = useChallenge(clubId, challengeId)
  const membersQuery = useClubMembers(clubId, Boolean(clubQuery.data))
  const entriesQuery = useChallengeEntries(clubId, challengeId, Boolean(challengeQuery.data))
  const blocksQuery = useMyBlocks(user.uid)

  const challenge = challengeQuery.data
  const visiblePresenceQuery = useVisiblePresence(
    clubId,
    challenge?.startDate,
    challenge?.endDate,
    Boolean(challenge),
  )
  const ownPresenceQuery = useOwnPresence(
    clubId,
    user.uid,
    challenge?.startDate,
    challenge?.endDate,
    Boolean(challenge),
  )

  const combinedPresence = useMemo(() => {
    const map = new Map()
    for (const item of visiblePresenceQuery.data ?? []) map.set(item.id, item)
    for (const item of ownPresenceQuery.data ?? []) map.set(item.id, item)
    return [...map.values()]
  }, [visiblePresenceQuery.data, ownPresenceQuery.data])

  const blockedUids = useMemo(() => blocksQuery.data ?? new Set(), [blocksQuery.data])

  const board = useMemo(
    () =>
      computeChallengeBoard({
        challenge,
        entries: entriesQuery.data ?? [],
        presence: combinedPresence,
        todayKey: today,
        blockedUids,
        viewerUid: user.uid,
      }),
    [challenge, entriesQuery.data, combinedPresence, today, blockedUids, user.uid],
  )

  const podium = useMemo(() => computePodium(board), [board])

  const myMember = (membersQuery.data ?? []).find((m) => m.uid === user.uid)
  const myRow = board.find((row) => row.uid === user.uid)
  const isOwner = Boolean(clubQuery.data && clubQuery.data.ownerUid === user.uid)

  const joinMutation = useMutation({
    mutationFn: () => joinChallenge({ clubId, challenge, uid: user.uid, member: myMember }),
    onSuccess: () => {
      setActionError(null)
      queryClient.invalidateQueries({ queryKey: turmaKeys.entries(clubId, challengeId) })
      queryClient.invalidateQueries({ queryKey: turmaKeys.presence(clubId, challenge.startDate, challenge.endDate) })
      queryClient.invalidateQueries({
        queryKey: turmaKeys.ownPresence(clubId, user.uid, challenge.startDate, challenge.endDate),
      })
      setFlash('Você entrou no desafio. Cada dia com treino concluído soma 1 ponto.')
    },
    onError: (err) => setActionError(errorMessage(err)),
  })

  const closeMutation = useMutation({
    mutationFn: () => closeChallenge({ clubId, challengeId }),
    onSuccess: () => {
      setActionError(null)
      queryClient.invalidateQueries({ queryKey: turmaKeys.challenge(clubId, challengeId) })
      queryClient.invalidateQueries({ queryKey: turmaKeys.challenges(clubId) })
      setFlash('Desafio encerrado. O pódio final já está na tela.')
    },
    onError: (err) => setActionError(errorMessage(err)),
  })

  if (challengeQuery.isPending) return <StatusScreen loading title="Abrindo desafio" />

  if (challengeQuery.isError) {
    const denied = challengeQuery.error?.code === 'permission-denied'
    return (
      <StatusScreen
        title={denied ? 'Desafio restrito à turma' : 'Não deu para abrir o desafio'}
        message={denied ? 'Entre na turma para acompanhar este desafio.' : errorMessage(challengeQuery.error)}
        action={denied ? 'Voltar para Turma' : 'Tentar de novo'}
        onAction={() => (denied ? navigate('/comunidade/turma', { replace: true }) : challengeQuery.refetch())}
      />
    )
  }

  if (!challenge) {
    return (
      <StatusScreen
        title="Desafio não encontrado"
        message="Este desafio não está mais disponível."
        action="Voltar para a turma"
        onAction={() => navigate(`/comunidade/turma/${clubId}`, { replace: true })}
      />
    )
  }

  const phase = challengePhase(challenge, today)
  const dayNumber = challengeDayNumber(challenge, today)
  const joinable = canJoinChallenge(challenge, today)

  const subtitle =
    phase === 'encerrado'
      ? `Encerrado · ${formatDayMonth(challenge.startDate)} a ${formatDayMonth(challenge.endDate)}`
      : phase === 'antes'
        ? `Começa em ${formatDayMonth(challenge.startDate)} · 7 dias`
        : `Dia ${dayNumber} de 7 · ${formatDayMonth(challenge.startDate)} a ${formatDayMonth(challenge.endDate)}`

  return (
    <>
      <BackLink to={`/comunidade/turma/${clubId}`}>{clubQuery.data?.name || 'Turma'}</BackLink>

      <header className="mb-6 mt-3">
        <h1 className="jf-display text-[2.5rem] leading-[0.95] sm:text-[2.75rem]">{challenge.title}</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">{subtitle}</p>
      </header>

      {flash && <Notice onClose={() => setFlash(null)}>{flash}</Notice>}
      {actionError && (
        <div className="mb-4">
          <ErrorLine>{actionError}</ErrorLine>
        </div>
      )}

      {/* Encerrado -> Pódio; Ativo/Antes -> Jornada pessoal ou entrada */}
      {phase === 'encerrado' ? (
        <PodiumCard podium={podium} uid={user.uid} />
      ) : myRow ? (
        <section
          aria-labelledby="minha-jornada-titulo"
          className="jf-surface-2 rounded-3xl p-5 shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.25),var(--elev-2)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="minha-jornada-titulo" className="text-[13px] font-medium text-muted-foreground">
                Sua jornada
              </h2>
              <p className="mt-1 flex items-baseline gap-1">
                <strong className="jf-num text-[3rem] leading-none text-primary">{myRow.points}</strong>
                <span className="jf-num text-[1.5rem] leading-none text-muted-foreground">/7</span>
              </p>
              <p className="mt-1 text-[13px] text-secondary-foreground">
                {myRow.points === 1 ? 'dia cumprido' : 'dias cumpridos'}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
              <span className="jf-num text-[1.5rem] leading-none text-foreground">{myRow.position}º lugar</span>
              {phase === 'ativo' && myRow.trainedToday ? (
                <span className="inline-flex h-7 items-center gap-1 rounded-full bg-accent/15 px-3 text-xs font-semibold text-accent">
                  <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                  Dia cumprido
                </span>
              ) : phase === 'ativo' ? (
                <span className="inline-flex h-7 items-center rounded-full bg-secondary px-3 text-xs font-medium text-secondary-foreground">
                  Falta hoje
                </span>
              ) : (
                <span className="inline-flex h-7 items-center rounded-full bg-primary/[0.14] px-3 text-xs font-semibold text-primary">
                  Inscrito
                </span>
              )}
            </div>
          </div>

          <JourneyDots journey={myRow.journey} size="full" className="mt-5" />

          {phase === 'ativo' && !myRow.trainedToday && (
            <div className="mt-5 border-t border-border/70 pt-4">
              <Button asChild size="lg" className="w-full">
                <Link to="/treino">
                  <Dumbbell />
                  Ir para o treino de hoje
                </Link>
              </Button>
            </div>
          )}
        </section>
      ) : joinable ? (
        <section aria-labelledby="entrar-desafio-titulo" className="jf-surface-2 rounded-3xl p-5">
          <h2 id="entrar-desafio-titulo" className="jf-display text-[1.75rem]">
            Entrar no desafio de 7 dias
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-secondary-foreground">
            Meta diária: concluir 1 treino no app. Ao entrar, seus dias de treino ficam visíveis para a turma dentro
            deste desafio.
          </p>
          <p className="mt-2 text-[13px] text-muted-foreground">
            Entrada aberta até {formatDayMonth(challenge.joinDeadlineDate)} (fim do 2º dia).
          </p>
          <Button
            size="lg"
            className="mt-5 w-full"
            onClick={() => joinMutation.mutate()}
            disabled={joinMutation.isPending || !myMember}
          >
            {joinMutation.isPending ? <Spinner className="size-5 text-primary-foreground" /> : <Trophy />}
            Entrar no desafio
          </Button>
        </section>
      ) : (
        <section className="jf-surface rounded-3xl px-5 py-4">
          <p className="text-[15px] font-semibold">Entradas encerradas</p>
          <p className="mt-1 text-[14px] text-muted-foreground">
            A entrada fica aberta até o fim do 2º dia ({formatDayMonth(challenge.joinDeadlineDate)}). Você pode
            acompanhar a classificação da turma abaixo.
          </p>
        </section>
      )}

      {/* Classificação ao vivo / Jornada completa da turma */}
      <section aria-labelledby="classificacao-desafio-titulo" className="mt-9 space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="classificacao-desafio-titulo" className="jf-display text-[1.75rem]">
            {phase === 'encerrado' ? 'Jornada da turma' : 'Classificação ao vivo'}
          </h2>
          <span className="text-[13px] text-muted-foreground">
            {plural(board.length, 'participante', 'participantes')}
          </span>
        </div>

        {entriesQuery.isPending || visiblePresenceQuery.isPending ? (
          <LoadingLine>Carregando participantes</LoadingLine>
        ) : entriesQuery.isError || visiblePresenceQuery.isError ? (
          <ErrorBlock
            message={errorMessage(entriesQuery.error ?? visiblePresenceQuery.error)}
            onRetry={() => {
              entriesQuery.refetch()
              visiblePresenceQuery.refetch()
            }}
          />
        ) : board.length === 0 ? (
          <div className="jf-surface rounded-3xl px-5 py-5">
            <p className="text-[15px] font-semibold">Nenhum participante ainda</p>
            <p className="mt-1 text-[14px] text-muted-foreground">
              {joinable
                ? 'Quem tocar em entrar aparece aqui com os 7 dias do desafio.'
                : 'Ninguém entrou neste desafio.'}
            </p>
          </div>
        ) : (
          <ol className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
            {board.map((row) => {
              const isMe = row.uid === user.uid
              const posColor =
                row.position === 1
                  ? 'text-primary'
                  : row.position === 2
                    ? 'text-foreground'
                    : 'text-muted-foreground'
              return (
                <li
                  key={row.uid}
                  className={cn('px-4 py-3.5 sm:px-5', isMe && 'bg-primary/[0.06]')}
                >
                  <div className="flex items-center gap-3">
                    <span className={cn('jf-num w-7 shrink-0 text-center text-[1.5rem] leading-none', posColor)}>
                      {row.position}º
                    </span>
                    <Avatar name={row.name} photoURL={row.photoURL} className="size-10" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5">
                        <span className="truncate text-[15px] font-semibold">{row.name}</span>
                        {isMe && (
                          <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-primary/[0.14] px-2 text-[11px] font-semibold text-primary">
                            Você
                          </span>
                        )}
                      </p>
                      <JourneyDots journey={row.journey} size="compact" className="mt-1.5" />
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="jf-num text-[1.625rem] leading-none text-foreground">
                        {row.points}
                        <span className="text-[1rem] text-muted-foreground">/7</span>
                      </p>
                      {phase === 'ativo' && row.trainedToday && (
                        <span className="mt-1 inline-block text-[11px] font-semibold text-accent">Hoje ok</span>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        )}

        <p className="text-[12px] leading-relaxed text-muted-foreground">
          1 ponto por dia com treino concluído no app, até 7 pontos. Empate: quem chegou primeiro a essa pontuação.
        </p>
      </section>

      {/* Dono pode encerrar manualmente */}
      {isOwner && phase !== 'encerrado' && (
        <section aria-label="Encerrar desafio" className="mt-9">
          <ConfirmAction
            label="Encerrar desafio agora"
            confirmLabel="Encerrar desafio"
            message="O desafio fecha agora e passa a mostrar o pódio final com os pontos registrados até hoje. Não dá para reabrir."
            pending={closeMutation.isPending}
            onConfirm={() => closeMutation.mutate()}
            className="w-full"
          />
        </section>
      )}
    </>
  )
}
