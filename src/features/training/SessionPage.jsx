import { useCallback, useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Play } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { BodyPair } from '@/components/BodyMap'
import { ConfirmAction } from '@/components/ConfirmAction'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { ALTERNATES_PATH, isAlternateProgram, workoutPath } from '@/lib/program/alternates'
import { daySummary } from '@/lib/program/model'
import { isDateKey, localDateKey, relativeDay } from '@/lib/training/dates'
import { sessionProgress } from '@/lib/training/flow'
import { createSession } from '@/lib/training/session'
import { createSessionDoc, discardSession, getExerciseStatsMany, newSessionId } from '@/lib/training/store'
import { settleWrite } from '@/lib/writes'
import { DayStatsLine } from './display'
import { canStartWorkout } from './session-start'
import { trainingKeys, useActiveProgram, useActiveSession, useProgram, useSession } from './queries'
import { SessionView } from './session/SessionView'

// Começar: lê os resumos dos exercícios (cache, em paralelo), monta a sessão já preenchida e grava.
// Offline a gravação vai para a fila do aparelho e a sessão abre na hora do mesmo jeito.
async function startWorkout({ uid, program, day, retroDate, queryClient }) {
  const ids = (day.items ?? []).map((item) => item.exerciseId)
  const statsById = await getExerciseStatsMany(uid, ids)
  for (const [id, stats] of Object.entries(statsById)) queryClient.setQueryData(trainingKeys.exerciseStats(uid, id), stats)
  const now = Date.now()
  const id = newSessionId(uid)
  const session = { ...createSession({ program, day, statsById, date: retroDate ?? localDateKey(now), retro: Boolean(retroDate), now }), id }
  await settleWrite(createSessionDoc(uid, id, session), { ms: 600 })
  return session
}

// Sem o cabeçalho do app (tela imersiva): a área segura do topo fica por conta daqui.
function Frame({ back, children }) {
  return (
    <div className="jf-safe-top">
      <BackLink to={back.to}>{back.label}</BackLink>
      {children}
    </div>
  )
}

// /treino/sessao/:dayId — sessão em andamento desse dia, ou começar (o "Começar treino" chega com state.start).
export function SessionPage() {
  const { dayId } = useParams()
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const uid = user.uid
  const active = useActiveSession(uid)
  const requested = params.get('alternativo')
  const current = active.data?.dayId === dayId ? active.data.programId : null
  const alternateId = isAlternateProgram(requested) ? requested : isAlternateProgram(current) ? current : null
  const main = useActiveProgram(uid, { enabled: !alternateId })
  const alternate = useProgram(uid, alternateId)
  const program = alternateId ? alternate : main
  const startedRef = useRef(false)
  const startingRef = useRef(false)
  // "Começar treino" chega com state.start (e state.retroDate no registro de outro dia).
  const wantsStart = Boolean(location.state?.start)
  const retroDate = isDateKey(location.state?.retroDate) ? location.state.retroDate : null

  const day = program.data?.days?.find((item) => item.id === dayId)
  const session = active.data
  const canStart = canStartWorkout(active, program, day)
  const start = useMutation({
    mutationFn: (date) => startWorkout({ uid, program: program.data, day, retroDate: date, queryClient }),
    // Mesmo se a pessoa já saiu da tela: a sessão existe e o Hoje mostra "Continuar treino".
    onSuccess: (session) => queryClient.setQueryData(trainingKeys.activeSession(uid), session),
    onSettled: () => { startingRef.current = false },
  })
  // Tira o "começar" do histórico (recarregar ou voltar não abre outra sessão). Callback da chamada:
  // não roda se a pessoa voltou durante o "Preparando as séries".
  const { mutate } = start
  const pathname = location.pathname + location.search
  const begin = useCallback(
    (date) => {
      // Releia o cache no toque: uma consulta pode ter encontrado uma sessão desde o último render.
      if (!canStart || startingRef.current || !canStartWorkout(queryClient.getQueryState(trainingKeys.activeSession(uid)), program, day)) return false
      startingRef.current = true
      mutate(date, { onSuccess: () => navigate(pathname, { replace: true, state: null }) })
      return true
    },
    [canStart, day, mutate, navigate, pathname, program, queryClient, uid],
  )

  // Sessão em andamento deste dia abre na hora, sem esperar o programa (ele só dá a observação e o vídeo).
  const resumable = !active.isPending && session?.dayId === dayId && (!alternateId || session?.programId === alternateId)

  useEffect(() => {
    if (!wantsStart || startedRef.current || !canStart) return
    startedRef.current = begin(retroDate)
  }, [wantsStart, retroDate, canStart, begin])

  const back = { to: day ? workoutPath('dia', { programId: program.data.id, dayId }) : alternateId ? ALTERNATES_PATH : '/treino', label: day?.name ?? 'Treino' }

  if (resumable && !start.isPending) {
    return <SessionView key={session.id} uid={uid} initial={session} program={program.data} mode={session.retro ? 'retro' : 'live'} />
  }

  if (start.isPending) {
    return (
      <Frame back={back}>
        <LoadingLine>Preparando as séries</LoadingLine>
      </Frame>
    )
  }

  if (active.isError || program.isError) {
    const error = active.error ?? program.error
    return (
      <Frame back={back}>
        <ErrorBlock message={errorMessage(error)} onRetry={() => (active.isError ? active.refetch() : program.refetch())} />
      </Frame>
    )
  }

  if (active.isPending || program.isPending) {
    const paused = (active.isPending && active.fetchStatus === 'paused') || (program.isPending && program.fetchStatus === 'paused')
    return (
      <Frame back={back}>
        {paused
          ? <ErrorLine>Esperando conexão para confirmar o treino.</ErrorLine>
          : <LoadingLine>Abrindo o treino</LoadingLine>}
      </Frame>
    )
  }

  if (session) return <OtherSessionRunning uid={uid} session={session} day={day} back={back} onDiscarded={() => (startedRef.current = false)} />

  if (!day) {
    return (
      <Frame back={back}>
        <h1 className="jf-display mt-4 text-[2.5rem]">Dia não encontrado</h1>
        <p className="mt-2 text-muted-foreground">O programa mudou e esse dia não existe mais. Volte e escolha outro.</p>
      </Frame>
    )
  }

  const summary = daySummary(day)
  return (
    <Frame back={back}>
      <header className="mb-6 mt-3">
        <h1 className="jf-display text-[2.75rem] leading-[0.95]">{day.name}</h1>
        {day.focus && <p className="mt-2 text-muted-foreground">{day.focus}</p>}
      </header>
      <div className="jf-surface flex items-center gap-4 rounded-3xl p-5">
        <BodyPair primary={summary.primary} secondary={summary.secondary} width={40} gap={4} />
        <div className="min-w-0">
          <p className="text-lg font-semibold">Pronto para começar</p>
          <DayStatsLine summary={summary} className="mt-1" />
        </div>
      </div>
      {start.isError && (
        <div className="mt-4">
          <ErrorLine>{errorMessage(start.error)}</ErrorLine>
        </div>
      )}
      <CtaBar>
        <Button size="lg" className="h-14 w-full text-base" disabled={!canStart} onClick={() => begin(retroDate)}>
          <Play />
          Começar treino
        </Button>
      </CtaBar>
    </Frame>
  )
}

// Já tem outro treino em andamento: continuar esse ou descartar e começar este.
function OtherSessionRunning({ uid, session, day, back, onDiscarded }) {
  const queryClient = useQueryClient()
  const discard = useMutation({
    mutationFn: () => settleWrite(discardSession(uid, session.id), { ms: 1200 }),
    onSuccess: () => {
      onDiscarded()
      queryClient.setQueryData(trainingKeys.activeSession(uid), null)
    },
  })
  const progress = sessionProgress(session.exercises)
  const today = localDateKey()
  return (
    <Frame back={back}>
      <h1 className="jf-display mt-4 text-[2.5rem] leading-[0.95]">{session.dayName} em andamento</h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {`Começou ${relativeDay(session.date, today)}, ${progress.done} de ${progress.total} séries feitas. Termine ou descarte esse antes de começar ${day ? `o ${day.name}` : 'outro'}.`}
      </p>
      <div className="mt-6 grid gap-3">
        <Button asChild size="lg" className="h-14 text-base">
          <Link to={workoutPath('sessao', session)}>
            <Play />
            Continuar {session.dayName}
          </Link>
        </Button>
        <ConfirmAction
          size="lg"
          className="w-full"
          label={`Descartar o ${session.dayName}`}
          message={`Descartar o ${session.dayName}? As séries marcadas não entram no histórico.`}
          confirmLabel="Descartar"
          pending={discard.isPending}
          onConfirm={() => discard.mutate()}
        />
        {discard.isError && <ErrorLine>{errorMessage(discard.error)}</ErrorLine>}
      </div>
      {discard.isPending && <Spinner className="mt-4 size-5" />}
    </Frame>
  )
}

// /treino/sessoes/:sessionId/editar — sessão concluída aberta para corrigir séries, duração e observação.
export function SessionEditPage() {
  const { sessionId } = useParams()
  const { user } = useAuth()
  const query = useSession(user.uid, sessionId)
  const alternateId = isAlternateProgram(query.data?.programId) ? query.data.programId : null
  const main = useActiveProgram(user.uid, { enabled: !alternateId })
  const alternate = useProgram(user.uid, alternateId)
  const program = alternateId ? alternate : main
  const back = { to: `/treino/resumo/${sessionId}`, label: 'Resumo' }

  if (query.isPending) {
    return (
      <Frame back={back}>
        <LoadingLine>Abrindo o treino</LoadingLine>
      </Frame>
    )
  }
  if (query.isError) {
    return (
      <Frame back={back}>
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      </Frame>
    )
  }
  const session = query.data
  if (!session || session.status !== 'done') {
    return (
      <Frame back={{ to: '/treino/historico', label: 'Histórico' }}>
        <h1 className="jf-display mt-4 text-[2.5rem]">Treino não encontrado</h1>
        <p className="mt-2 text-muted-foreground">Ele foi excluído ou ainda não foi concluído.</p>
      </Frame>
    )
  }
  return <SessionView key={session.id} uid={user.uid} initial={session} program={program.data} mode="edit" />
}
