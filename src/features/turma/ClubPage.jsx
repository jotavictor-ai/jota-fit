import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  ChevronRight,
  Copy,
  Link2,
  Pencil,
  RefreshCw,
  Share2,
  Trophy,
  UserMinus,
} from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { BackLink } from '@/components/BackLink'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Notice } from '@/components/Notice'
import { Segmented } from '@/components/Segmented'
import { Sheet } from '@/components/Sheet'
import { Spinner, StatusScreen } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { isExpired, toMillis } from '@/lib/invite-model'
import { LIMITES, useAcesso } from '@/lib/plano/acesso'
import { useMyBlocks } from '@/lib/social/shared'
import { formatDayMonth, formatMonth } from '@/lib/training/dates'
import {
  CHALLENGE_TITLE_MAX,
  CLUB_NAME_MAX,
  canJoinChallenge,
  challengeDayNumber,
  challengePhase,
  clubInviteLink,
  computeChallengeBoard,
  computeRanking,
  countActiveChallenges,
  countUserDays,
  fortalezaMonthRange,
  fortalezaToday,
  fortalezaWeekRange,
  nextMonday,
  pickHighlightChallenge,
  validateChallengeTitle,
  validateClubName,
} from '@/lib/turma/model'
import {
  createChallenge,
  createClubInvite,
  leaveClub,
  removeClubMember,
  renameClub,
  renewClubInvite,
  revokeClubInvite,
  setShowInRanking,
  syncMembershipClubName,
} from '@/lib/turma/service'
import { cn, dayMonth, plural } from '@/lib/utils'
import { JourneyDots } from './JourneyDots'
import {
  turmaKeys,
  useChallengeEntries,
  useClub,
  useClubChallenges,
  useClubMembers,
  useMyMemberships,
  useOpenClubInvites,
  useOwnPresence,
  useVisiblePresence,
} from './queries'
import { PlanLimitBanner, RankSwitch } from './TurmaControls'
import { useClubShareFeedback } from './useClubShareFeedback'

const PERIOD_OPTIONS = [
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mês' },
]

// ---------- Sheets do dono ----------

function RenameClubSheet({ open, onClose, club, ownerUid, openInviteTokens, onRenamed }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(club.name)
  const [error, setError] = useState(null)

  const mutation = useMutation({
    mutationFn: () => renameClub({ clubId: club.id, ownerUid, name, openInviteTokens }),
    onSuccess: (cleanName) => {
      queryClient.invalidateQueries({ queryKey: turmaKeys.club(club.id) })
      queryClient.invalidateQueries({ queryKey: turmaKeys.memberships(ownerUid) })
      queryClient.invalidateQueries({ queryKey: turmaKeys.invites(ownerUid, club.id) })
      setError(null)
      onClose()
      onRenamed(`Nome atualizado para "${cleanName}".`)
    },
    onError: (err) => setError(errorMessage(err)),
  })

  function handleSubmit(event) {
    event.preventDefault()
    const problem = validateClubName(name)
    setError(problem)
    if (!problem) mutation.mutate()
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!mutation.isPending) {
          setName(club.name)
          setError(null)
          onClose()
        }
      }}
      title="Renomear turma"
      footer={
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" form="rename-club-form" className="flex-1" disabled={mutation.isPending}>
            {mutation.isPending && <Spinner className="size-[18px] text-primary-foreground" />}
            Salvar nome
          </Button>
        </div>
      }
    >
      <form id="rename-club-form" onSubmit={handleSubmit} noValidate className="space-y-4 pt-2">
        <div>
          <label htmlFor="rename-club-input" className="block text-sm font-medium text-secondary-foreground">
            Novo nome
          </label>
          <Input
            id="rename-club-input"
            autoFocus
            maxLength={CLUB_NAME_MAX}
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'rename-club-error' : undefined}
            disabled={mutation.isPending}
            className="mt-2"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">De 2 a 40 caracteres.</p>
        </div>
        <ErrorLine id="rename-club-error">{error}</ErrorLine>
      </form>
    </Sheet>
  )
}

function CreateChallengeSheet({ open, onClose, clubId, ownerUid, ownerName, today }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [startChoice, setStartChoice] = useState('hoje')
  const [error, setError] = useState(null)

  const monday = nextMonday(today)
  const startDate = startChoice === 'hoje' ? today : monday

  const mutation = useMutation({
    mutationFn: () => createChallenge({ clubId, title, startDate, ownerUid, ownerName }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: turmaKeys.challenges(clubId) })
      setTitle('')
      setStartChoice('hoje')
      setError(null)
      onClose()
      navigate(`/comunidade/turma/${clubId}/desafio/${created.id}`, {
        state: { flash: 'Desafio de 7 dias criado. Quem quiser entra até o fim do 2º dia.' },
      })
    },
    onError: (err) => setError(errorMessage(err)),
  })

  function handleSubmit(event) {
    event.preventDefault()
    const problem = validateChallengeTitle(title)
    setError(problem)
    if (!problem) mutation.mutate()
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!mutation.isPending) {
          setError(null)
          onClose()
        }
      }}
      title="Novo desafio de 7 dias"
      subtitle="Meta fixa: concluir 1 treino no app por dia. Encerra sozinho no fim do 7º dia."
      footer={
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" form="create-challenge-form" className="flex-1" disabled={mutation.isPending}>
            {mutation.isPending ? <Spinner className="size-[18px] text-primary-foreground" /> : <Trophy />}
            Criar desafio
          </Button>
        </div>
      }
    >
      <form id="create-challenge-form" onSubmit={handleSubmit} noValidate className="space-y-5 pt-2">
        <div>
          <label htmlFor="challenge-title-input" className="block text-sm font-medium text-secondary-foreground">
            Título curto
          </label>
          <Input
            id="challenge-title-input"
            autoFocus
            maxLength={CHALLENGE_TITLE_MAX}
            placeholder="Ex.: Semana sem falhar"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'create-challenge-error' : undefined}
            disabled={mutation.isPending}
            className="mt-2"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-secondary-foreground">Quando começa</legend>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStartChoice('hoje')}
              disabled={mutation.isPending}
              aria-pressed={startChoice === 'hoje'}
              className={cn(
                'jf-press flex min-h-14 flex-col items-start justify-center rounded-2xl px-4 py-2.5 text-left transition-colors duration-150 ease-out',
                startChoice === 'hoje'
                  ? 'bg-primary/[0.14] text-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]'
                  : 'bg-secondary/70 text-secondary-foreground hover:bg-secondary',
              )}
            >
              <span className="text-[15px] font-semibold">Hoje</span>
              <span className="text-xs text-muted-foreground">{formatDayMonth(today)}</span>
            </button>
            <button
              type="button"
              onClick={() => setStartChoice('segunda')}
              disabled={mutation.isPending}
              aria-pressed={startChoice === 'segunda'}
              className={cn(
                'jf-press flex min-h-14 flex-col items-start justify-center rounded-2xl px-4 py-2.5 text-left transition-colors duration-150 ease-out',
                startChoice === 'segunda'
                  ? 'bg-primary/[0.14] text-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]'
                  : 'bg-secondary/70 text-secondary-foreground hover:bg-secondary',
              )}
            >
              <span className="text-[15px] font-semibold">Próxima segunda</span>
              <span className="text-xs text-muted-foreground">{formatDayMonth(monday)}</span>
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            Cada membro decide se entra até o fim do 2º dia.
          </p>
        </fieldset>

        <ErrorLine id="create-challenge-error">{error}</ErrorLine>
      </form>
    </Sheet>
  )
}

// ---------- Card do desafio em destaque ----------

function ChallengeHighlight({ clubId, challenge, today, uid, blockedUids }) {
  const phase = challengePhase(challenge, today)
  const dayNumber = challengeDayNumber(challenge, today)
  const joinable = canJoinChallenge(challenge, today)
  const entriesQuery = useChallengeEntries(clubId, challenge.id, true)
  const presenceQuery = useVisiblePresence(clubId, challenge.startDate, challenge.endDate, true)
  const ownPresenceQuery = useOwnPresence(clubId, uid, challenge.startDate, challenge.endDate, true)

  const combinedPresence = useMemo(() => {
    const map = new Map()
    for (const item of presenceQuery.data ?? []) map.set(item.id, item)
    for (const item of ownPresenceQuery.data ?? []) map.set(item.id, item)
    return [...map.values()]
  }, [presenceQuery.data, ownPresenceQuery.data])

  const board = useMemo(
    () =>
      computeChallengeBoard({
        challenge,
        entries: entriesQuery.data ?? [],
        presence: combinedPresence,
        todayKey: today,
        blockedUids,
        viewerUid: uid,
      }),
    [challenge, entriesQuery.data, combinedPresence, today, blockedUids, uid],
  )

  const myRow = board.find((row) => row.uid === uid)

  const statusText =
    phase === 'encerrado'
      ? 'Encerrado · ver pódio'
      : phase === 'antes'
        ? `Começa em ${formatDayMonth(challenge.startDate)}`
        : `Dia ${dayNumber} de 7`

  return (
    <Link
      to={`/comunidade/turma/${clubId}/desafio/${challenge.id}`}
      className="jf-surface-2 jf-press block rounded-3xl p-5 shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.3),var(--elev-2)] hover:bg-card-raised focus-visible:outline-offset-2"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-primary/[0.16] px-2.5 text-xs font-semibold text-primary">
              <Trophy className="size-3.5" aria-hidden="true" />
              {statusText}
            </span>
            {phase === 'ativo' && myRow?.trainedToday && (
              <span className="inline-flex h-6 items-center gap-1 rounded-full bg-accent/15 px-2.5 text-xs font-semibold text-accent">
                <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                Dia cumprido
              </span>
            )}
          </div>
          <h2 className="jf-display mt-2.5 text-[1.875rem] leading-[1.02]">{challenge.title}</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {formatDayMonth(challenge.startDate)} a {formatDayMonth(challenge.endDate)}
            {entriesQuery.isSuccess ? ` · ${plural(board.length, 'participante', 'participantes')}` : ''}
          </p>
        </div>
        <ChevronRight className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
      </div>

      {myRow ? (
        <div className="mt-4 space-y-3 border-t border-border/70 pt-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[14px] text-secondary-foreground">
              <strong className="jf-num text-[1.625rem] leading-none text-primary">{myRow.points}</strong>
              <span className="jf-num text-base text-muted-foreground">/7</span>{' '}
              {myRow.points === 1 ? 'dia cumprido' : 'dias cumpridos'}
            </p>
            <span className="jf-num text-[1.25rem] text-foreground">{myRow.position}º lugar</span>
          </div>
          <JourneyDots journey={myRow.journey} size="compact" />
        </div>
      ) : phase !== 'encerrado' ? (
        <p className="mt-3 border-t border-border/70 pt-3 text-[14px] font-medium text-primary">
          {joinable
            ? `Toque para entrar no desafio (aberto até ${formatDayMonth(challenge.joinDeadlineDate)})`
            : 'Entradas encerradas. Toque para acompanhar a classificação.'}
        </p>
      ) : (
        <p className="mt-3 border-t border-border/70 pt-3 text-[14px] font-medium text-primary">
          Abrir pódio e jornada final da turma
        </p>
      )}
    </Link>
  )
}

// ---------- Seção de convite (só dono) ----------

function ClubInviteSection({ club, membersCount, uid }) {
  const queryClient = useQueryClient()
  const invitesQuery = useOpenClubInvites(uid, club.id, true)
  const acessoGrande = useAcesso('turma-grande')
  const feedback = useClubShareFeedback()
  const [now] = useState(() => Date.now())
  const [error, setError] = useState(null)

  const openInvites = invitesQuery.data ?? []
  const validInvites = openInvites.filter((inv) => !isExpired(inv, now))
  const activeInvite = validInvites[0] ?? null
  const atMemberLimit = membersCount >= LIMITES.pessoasPorTurmaGratis && !acessoGrande.permitido

  const createMutation = useMutation({
    mutationFn: () =>
      createClubInvite({
        clubId: club.id,
        clubName: club.name,
        ownerUid: uid,
        ownerName: club.ownerName,
      }),
    onSuccess: () => {
      setError(null)
      queryClient.invalidateQueries({ queryKey: turmaKeys.invites(uid, club.id) })
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const renewMutation = useMutation({
    mutationFn: () =>
      renewClubInvite({
        clubId: club.id,
        clubName: club.name,
        ownerUid: uid,
        ownerName: club.ownerName,
        previousTokens: openInvites.map((inv) => inv.id),
      }),
    onSuccess: () => {
      setError(null)
      queryClient.invalidateQueries({ queryKey: turmaKeys.invites(uid, club.id) })
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const revokeMutation = useMutation({
    mutationFn: (token) => revokeClubInvite(token),
    onSuccess: () => {
      setError(null)
      queryClient.invalidateQueries({ queryKey: turmaKeys.invites(uid, club.id) })
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const url = activeInvite ? clubInviteLink(window.location.origin, activeInvite.id) : null
  const busy = createMutation.isPending || renewMutation.isPending || revokeMutation.isPending

  return (
    <section aria-labelledby="convite-turma-titulo" className="mt-9 space-y-3">
      <h2 id="convite-turma-titulo" className="jf-display text-[1.75rem]">
        Convite da turma
      </h2>

      {atMemberLimit ? (
        <PlanLimitBanner
          message={`Esta turma chegou a ${LIMITES.pessoasPorTurmaGratis} pessoas, limite do plano grátis. Quem já está segue normalmente. Para convidar mais gente, veja o plano Equipe.`}
        />
      ) : invitesQuery.isPending ? (
        <LoadingLine>Carregando link de convite</LoadingLine>
      ) : invitesQuery.isError ? (
        <ErrorBlock message={errorMessage(invitesQuery.error)} onRetry={() => invitesQuery.refetch()} />
      ) : activeInvite ? (
        <div className="jf-surface rounded-3xl p-5">
          <p className="text-[14px] leading-relaxed text-secondary-foreground">
            Mande este link para a galera entrar. Vale até{' '}
            <span className="font-semibold text-foreground">{dayMonth(toMillis(activeInvite.expiresAt))}</span> (30
            dias).
          </p>

          <label htmlFor="club-invite-url" className="sr-only">
            Link de convite da turma
          </label>
          <Input
            id="club-invite-url"
            readOnly
            value={url}
            onFocus={(event) => event.target.select()}
            className="mt-3.5 truncate text-[14px] text-secondary-foreground"
          />

          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => feedback.copy(url)} disabled={busy}>
              {feedback.result === 'copied' ? <Check className="text-accent" /> : <Copy />}
              {feedback.result === 'copied' ? 'Copiado' : 'Copiar link'}
            </Button>
            <Button
              onClick={() =>
                feedback.share({
                  title: `Convite para ${club.name}`,
                  text: `Entre na turma ${club.name} no Jota Fit.`,
                  url,
                })
              }
              disabled={busy}
            >
              <Share2 />
              Compartilhar
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2"
              onClick={() => renewMutation.mutate()}
              disabled={busy}
            >
              {renewMutation.isPending ? <Spinner className="size-4" /> : <RefreshCw />}
              Renovar link
            </Button>
            <ConfirmAction
              size="sm"
              panelClassName="basis-full"
              label="Revogar link"
              message="Quem abrir este link não consegue mais entrar na turma. Os membros atuais continuam."
              confirmLabel="Revogar link"
              pending={revokeMutation.isPending}
              onConfirm={() => revokeMutation.mutate(activeInvite.id)}
            />
          </div>

          <p aria-live="polite" className={feedback.result === 'failed' ? 'mt-2 text-sm text-muted-foreground' : 'sr-only'}>
            {feedback.message}
          </p>
          <ErrorLine>{error}</ErrorLine>
        </div>
      ) : (
        <div className="jf-surface rounded-3xl p-5">
          <p className="text-[14px] leading-relaxed text-muted-foreground">
            Gere um link com validade de 30 dias para os alunos entrarem por conta própria.
          </p>
          <Button className="mt-4 w-full" size="lg" onClick={() => createMutation.mutate()} disabled={busy}>
            {createMutation.isPending ? <Spinner className="size-5 text-primary-foreground" /> : <Link2 />}
            Gerar link de convite
          </Button>
          <div className="mt-3">
            <ErrorLine>{error}</ErrorLine>
          </div>
        </div>
      )}
    </section>
  )
}

// ---------- Página da Turma ----------

export function ClubPage() {
  const { clubId } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [period, setPeriod] = useState('semana')
  const [renameOpen, setRenameOpen] = useState(false)
  const [challengeOpen, setChallengeOpen] = useState(false)
  const [actionError, setActionError] = useState(null)
  const [flash, setFlash] = useState(() => location.state?.flash ?? null)
  const today = fortalezaToday()

  useEffect(() => {
    if (location.state?.flash) navigate('.', { replace: true, state: null })
  }, [location.state, navigate])

  const clubQuery = useClub(clubId)
  const club = clubQuery.data
  const isOwner = Boolean(club && club.ownerUid === user.uid)

  const membersQuery = useClubMembers(clubId, Boolean(club))
  const challengesQuery = useClubChallenges(clubId, Boolean(club))
  const membershipsQuery = useMyMemberships(user.uid)
  const blocksQuery = useMyBlocks(user.uid)
  const openInvitesQuery = useOpenClubInvites(user.uid, clubId, isOwner)
  const acessoDesafio = useAcesso('desafio-varios')

  const range = useMemo(
    () => (period === 'semana' ? fortalezaWeekRange(today) : fortalezaMonthRange(today)),
    [period, today],
  )

  const visiblePresenceQuery = useVisiblePresence(clubId, range.start, range.end, Boolean(club))
  const ownPresenceQuery = useOwnPresence(clubId, user.uid, range.start, range.end, Boolean(club))

  // Sincroniza clubName na membership se o dono renomeou a turma depois que a pessoa entrou.
  const myMembership = (membershipsQuery.data ?? []).find((item) => item.clubId === clubId)
  useEffect(() => {
    if (club && myMembership && myMembership.clubName !== club.name) {
      syncMembershipClubName({ uid: user.uid, clubId: club.id, clubName: club.name }).then(() => {
        queryClient.invalidateQueries({ queryKey: turmaKeys.memberships(user.uid) })
      })
    }
  }, [club, myMembership, user.uid, queryClient])

  const members = useMemo(() => membersQuery.data ?? [], [membersQuery.data])
  const myMember = members.find((m) => m.uid === user.uid)
  const challenges = useMemo(() => challengesQuery.data ?? [], [challengesQuery.data])
  const blockedUids = useMemo(() => blocksQuery.data ?? new Set(), [blocksQuery.data])

  const ranking = useMemo(
    () =>
      computeRanking({
        members,
        presence: visiblePresenceQuery.data ?? [],
        startDate: range.start,
        endDate: range.end,
        blockedUids,
      }),
    [members, visiblePresenceQuery.data, range.start, range.end, blockedUids],
  )

  const ownDays = useMemo(
    () => countUserDays(ownPresenceQuery.data ?? [], user.uid, range.start, range.end),
    [ownPresenceQuery.data, user.uid, range.start, range.end],
  )

  const highlightChallenge = useMemo(() => pickHighlightChallenge(challenges, today), [challenges, today])
  const otherChallenges = useMemo(
    () => challenges.filter((c) => c.id !== highlightChallenge?.id),
    [challenges, highlightChallenge],
  )
  const activeChallengesCount = useMemo(() => countActiveChallenges(challenges, today), [challenges, today])
  const hitChallengeLimit =
    isOwner && activeChallengesCount >= LIMITES.desafiosAtivosPorTurmaGratis && !acessoDesafio.permitido

  const toggleRankingMutation = useMutation({
    mutationFn: (nextValue) =>
      setShowInRanking({
        clubId,
        uid: user.uid,
        showInRanking: nextValue,
        challenges,
        todayKey: today,
      }),
    onSuccess: (_, nextValue) => {
      setActionError(null)
      queryClient.invalidateQueries({ queryKey: turmaKeys.members(clubId) })
      queryClient.invalidateQueries({ queryKey: turmaKeys.presence(clubId, range.start, range.end) })
      queryClient.invalidateQueries({ queryKey: turmaKeys.ownPresence(clubId, user.uid, range.start, range.end) })
      setFlash(nextValue ? 'Agora você aparece no ranking da turma.' : 'Você saiu do ranking. Só você vê seus dias.')
    },
    onError: (err) => setActionError(errorMessage(err)),
  })

  const leaveMutation = useMutation({
    mutationFn: () => leaveClub({ clubId, uid: user.uid }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: turmaKeys.memberships(user.uid) })
      navigate('/comunidade/turma', {
        replace: true,
        state: { flash: `Você saiu da turma ${club.name}.` },
      })
    },
    onError: (err) => setActionError(errorMessage(err)),
  })

  const removeMemberMutation = useMutation({
    mutationFn: (memberUid) => removeClubMember({ clubId, memberUid }),
    onSuccess: () => {
      setActionError(null)
      queryClient.invalidateQueries({ queryKey: turmaKeys.members(clubId) })
      setFlash('Membro removido da turma.')
    },
    onError: (err) => setActionError(errorMessage(err)),
  })

  if (clubQuery.isPending) return <StatusScreen loading title="Abrindo turma" />

  if (clubQuery.isError) {
    const denied = clubQuery.error?.code === 'permission-denied'
    return (
      <StatusScreen
        title={denied ? 'Turma restrita aos membros' : 'Não deu para abrir a turma'}
        message={
          denied
            ? 'Só quem faz parte desta turma pode ver o ranking e os desafios.'
            : errorMessage(clubQuery.error)
        }
        action={denied ? 'Voltar para Turma' : 'Tentar de novo'}
        onAction={() => (denied ? navigate('/comunidade/turma', { replace: true }) : clubQuery.refetch())}
      />
    )
  }

  if (!club) {
    return (
      <StatusScreen
        title="Turma não encontrada"
        message="Esta turma não está disponível ou você não faz mais parte dela."
        action="Voltar para Turma"
        onAction={() => navigate('/comunidade/turma', { replace: true })}
      />
    )
  }

  const periodCaption =
    period === 'semana'
      ? `${formatDayMonth(range.start)} a ${formatDayMonth(range.end)}`
      : formatMonth(range.month)

  return (
    <>
      <BackLink to="/comunidade/turma">Turma</BackLink>

      <header className="mb-6 mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="jf-display text-[2.5rem] leading-[0.95] sm:text-[2.75rem]">{club.name}</h1>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Personal {club.ownerName}
            {membersQuery.isSuccess ? ` · ${plural(members.length, 'pessoa', 'pessoas')}` : ''}
          </p>
        </div>
        {isOwner && (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0"
            onClick={() => setRenameOpen(true)}
            aria-label="Renomear turma"
          >
            <Pencil />
            Renomear
          </Button>
        )}
      </header>

      {flash && <Notice onClose={() => setFlash(null)}>{flash}</Notice>}
      {actionError && (
        <div className="mb-4">
          <ErrorLine>{actionError}</ErrorLine>
        </div>
      )}

      {/* Desafio de 7 dias em destaque */}
      <section aria-label="Desafio de 7 dias" className="space-y-3">
        {challengesQuery.isPending ? (
          <LoadingLine>Carregando desafios</LoadingLine>
        ) : challengesQuery.isError ? (
          <ErrorBlock message={errorMessage(challengesQuery.error)} onRetry={() => challengesQuery.refetch()} />
        ) : highlightChallenge ? (
          <ChallengeHighlight
            clubId={clubId}
            challenge={highlightChallenge}
            today={today}
            uid={user.uid}
            blockedUids={blockedUids}
          />
        ) : isOwner ? (
          <div className="jf-surface rounded-3xl p-5">
            <h2 className="jf-display text-[1.75rem]">Desafio de 7 dias</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">
              Lance um desafio para a turma treinar todo dia durante 7 dias, com classificação ao vivo e pódio no fim.
            </p>
            <Button size="lg" className="mt-4 w-full" onClick={() => setChallengeOpen(true)}>
              <Trophy />
              Criar desafio de 7 dias
            </Button>
          </div>
        ) : null}

        {isOwner && highlightChallenge && !hitChallengeLimit && (
          <Button variant="secondary" className="w-full" onClick={() => setChallengeOpen(true)}>
            <Trophy />
            Novo desafio de 7 dias
          </Button>
        )}

        {hitChallengeLimit && (
          <PlanLimitBanner
            message={`O plano grátis permite ${LIMITES.desafiosAtivosPorTurmaGratis} desafio ativo por turma. Para rodar outros ao mesmo tempo, veja o plano Equipe.`}
          />
        )}
      </section>

      {/* Ranking por dias de treino */}
      <section aria-labelledby="ranking-turma-titulo" className="mt-9 space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="ranking-turma-titulo" className="jf-display text-[1.75rem]">
            Ranking de dias
          </h2>
          <span className="text-[13px] text-muted-foreground">{periodCaption}</span>
        </div>

        <Segmented options={PERIOD_OPTIONS} value={period} onChange={setPeriod} label="Período do ranking" />

        {myMember && (
          <div className="jf-surface rounded-3xl p-5">
            <RankSwitch
              checked={Boolean(myMember.showInRanking)}
              onChange={(next) => toggleRankingMutation.mutate(next)}
              disabled={toggleRankingMutation.isPending}
              label="Aparecer no ranking"
              description={
                myMember.showInRanking
                  ? 'A turma vê seu nome, foto e dias de treino.'
                  : 'Só você vê os seus dias. Ative quando quiser entrar.'
              }
            />
          </div>
        )}

        {myMember && !myMember.showInRanking && (
          <div className="jf-surface rounded-3xl px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] text-muted-foreground">
                  Sua contagem ({period === 'semana' ? 'semana' : 'mês'}) · só você vê
                </p>
                <p className="mt-1 flex items-baseline gap-1.5">
                  <strong className="jf-num text-[2.25rem] leading-none text-primary">
                    {ownPresenceQuery.isPending ? '-' : ownDays.days}
                  </strong>
                  <span className="text-[15px] text-secondary-foreground">
                    {ownDays.days === 1 ? 'dia de treino' : 'dias de treino'}
                  </span>
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0"
                onClick={() => toggleRankingMutation.mutate(true)}
                disabled={toggleRankingMutation.isPending}
              >
                Entrar no ranking
              </Button>
            </div>
          </div>
        )}

        {membersQuery.isPending || visiblePresenceQuery.isPending ? (
          <LoadingLine>Carregando ranking</LoadingLine>
        ) : visiblePresenceQuery.isError ? (
          <ErrorBlock
            message={errorMessage(visiblePresenceQuery.error)}
            onRetry={() => visiblePresenceQuery.refetch()}
          />
        ) : ranking.length === 0 ? (
          <div className="jf-surface rounded-3xl px-5 py-5">
            <p className="text-[15px] font-semibold">Ninguém no ranking ainda</p>
            <p className="mt-1 text-[14px] text-muted-foreground">
              O ranking é opcional. Quem ativar a chave acima aparece aqui com os dias de treino concluídos no app.
            </p>
          </div>
        ) : (
          <ol className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
            {ranking.map((row) => {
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
                  className={cn(
                    'flex min-h-[4.25rem] items-center gap-3 px-4 py-3 sm:px-5',
                    isMe && 'bg-primary/[0.06]',
                  )}
                >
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
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={cn('jf-num text-[1.625rem] leading-none', row.days > 0 ? 'text-foreground' : 'text-muted-foreground')}>
                      {row.days}
                    </span>
                    <span className="ml-1 text-[12px] text-muted-foreground">
                      {row.days === 1 ? 'dia' : 'dias'}
                    </span>
                  </div>
                </li>
              )
            })}
          </ol>
        )}

        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Conta 1 dia por data com treino concluído no app (fuso de Fortaleza). Empate: quem chegou primeiro a esse
          número.
        </p>
      </section>

      {/* Outros desafios */}
      {otherChallenges.length > 0 && (
        <section aria-labelledby="outros-desafios-titulo" className="mt-9 space-y-3">
          <h2 id="outros-desafios-titulo" className="jf-display text-[1.75rem]">
            Outros desafios
          </h2>
          <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
            {otherChallenges.map((ch) => {
              const phase = challengePhase(ch, today)
              return (
                <li key={ch.id}>
                  <Link
                    to={`/comunidade/turma/${clubId}/desafio/${ch.id}`}
                    className="flex min-h-[4.25rem] items-center justify-between gap-3 px-5 py-3 hover:bg-secondary/40 focus-visible:-outline-offset-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{ch.title}</p>
                      <p className="text-[13px] text-muted-foreground">
                        {formatDayMonth(ch.startDate)} a {formatDayMonth(ch.endDate)} ·{' '}
                        {phase === 'encerrado' ? 'Encerrado' : phase === 'antes' ? 'Em breve' : 'Ativo'}
                      </p>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* Convite (só dono) */}
      {isOwner && <ClubInviteSection club={club} membersCount={members.length} uid={user.uid} />}

      {/* Membros (só nome e foto; nenhum dado de treino) */}
      <section aria-labelledby="membros-turma-titulo" className="mt-9 space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="membros-turma-titulo" className="jf-display text-[1.75rem]">
            Membros
          </h2>
          <span className="text-[13px] text-muted-foreground">{plural(members.length, 'pessoa', 'pessoas')}</span>
        </div>

        {membersQuery.isPending ? (
          <LoadingLine>Carregando membros</LoadingLine>
        ) : membersQuery.isError ? (
          <ErrorBlock message={errorMessage(membersQuery.error)} onRetry={() => membersQuery.refetch()} />
        ) : (
          <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
            {members.map((member) => (
              <li key={member.uid} className="px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Membro leva ao perfil no feed (a tela do perfil explica quando a pessoa não entrou no feed). */}
                  <Link
                    to={member.uid === user.uid ? '/comunidade/privacidade' : `/comunidade/pessoa/${member.uid}`}
                    state={{ from: `/comunidade/turma/${clubId}` }}
                    aria-label={member.uid === user.uid ? 'Seu perfil no feed' : `Perfil de ${member.name} no feed`}
                    className="jf-press -my-1 flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-2xl py-1"
                  >
                    <Avatar name={member.name} photoURL={member.photoURL} className="size-10" />
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="truncate font-semibold">{member.name}</span>
                      {member.role === 'dono' && (
                        <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-primary/[0.14] px-2 text-[11px] font-semibold text-primary">
                          Personal
                        </span>
                      )}
                    </span>
                  </Link>
                  {isOwner && member.role === 'membro' && (
                    <ConfirmAction
                      size="sm"
                      icon={UserMinus}
                      label="Remover"
                      panelClassName="basis-full"
                      message={`Remover ${member.name} da turma? Essa pessoa deixa de ver o ranking e os desafios.`}
                      confirmLabel="Remover da turma"
                      pending={removeMemberMutation.isPending}
                      onConfirm={() => removeMemberMutation.mutate(member.uid)}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Sair da turma (só membro) */}
      {myMember && myMember.role === 'membro' && (
        <section aria-label="Sair da turma" className="mt-9">
          <ConfirmAction
            label="Sair da turma"
            confirmLabel="Sair da turma"
            message={`Sair de ${club.name}? Você deixa de ver o ranking e os desafios desta turma.`}
            pending={leaveMutation.isPending}
            onConfirm={() => leaveMutation.mutate()}
            className="w-full"
          />
        </section>
      )}

      {isOwner && (
        <>
          <RenameClubSheet
            open={renameOpen}
            onClose={() => setRenameOpen(false)}
            club={club}
            ownerUid={user.uid}
            openInviteTokens={(openInvitesQuery.data ?? []).map((inv) => inv.id)}
            onRenamed={setFlash}
          />
          <CreateChallengeSheet
            open={challengeOpen}
            onClose={() => setChallengeOpen(false)}
            clubId={club.id}
            ownerUid={user.uid}
            ownerName={club.ownerName}
            today={today}
          />
        </>
      )}
    </>
  )
}
