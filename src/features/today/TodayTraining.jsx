import { useEffect } from 'react'
import { workoutPath } from '@/lib/program/alternates'
import { hasPlannedExercises } from '@/lib/skills/ladder'
import { Link } from 'react-router'
import { ArrowUpRight, ChevronRight, CircleCheck, Dumbbell, Play, Plus } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { BodyPair } from '@/components/BodyMap'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { ProgressRing } from '@/components/ProgressRing'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { MilestoneCard } from '@/features/progress/MilestoneCard'
import { DayStatsLine } from '@/features/training/display'
import { useActiveProgram, useActiveSession, useExerciseStatsMany, useHasCoach, useTrainingStats } from '@/features/training/queries'
import { RetroButton } from '@/features/training/RetroSheet'
import { useNow } from '@/features/training/session/hooks'
import { errorMessage } from '@/lib/errors'
import { daySummary } from '@/lib/program/model'
import { principalBlockExerciseIds, todayBlockSteps } from '@/lib/training/block-steps'
import { sessionProgress } from '@/lib/training/flow'
import { formatClock } from '@/lib/training/format'
import { resolveTodayTraining } from '@/lib/training/today'
import { markStartup } from '@/lib/startup-performance'
import { cn, firstName } from '@/lib/utils'
import { RecentSessions, WeekStrip } from './WeekStrip'

function Elapsed({ startedAt }) {
  const now = useNow(1000)
  return <span className="jf-num text-[15px] text-primary">{formatClock(now - startedAt)}</span>
}

// Sessão em andamento: anel com as séries feitas e o "Continuar treino".
function ContinueCard({ session }) {
  const progress = sessionProgress(session.exercises)
  return (
    <div className="jf-surface rounded-3xl p-5">
      <div className="flex items-center gap-4">
        <ProgressRing value={progress.ratio} size={72} stroke={6} label={`${progress.done} de ${progress.total} séries feitas`}>
          <span className="jf-num text-[17px] leading-none">
            {progress.done}
            <span className="text-muted-foreground">/{progress.total}</span>
          </span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <p className="jf-display text-[2.25rem] leading-none">{session.dayName}</p>
          <p className="mt-1.5 text-[15px] text-secondary-foreground">
            {session.retro ? 'Registro em andamento' : 'Em andamento'}
            {!session.retro && (
              <>
                {' · '}
                <Elapsed startedAt={session.startedAt} />
              </>
            )}
          </p>
        </div>
      </div>
      <Button asChild size="lg" className="mt-5 h-14 w-full text-base">
        <Link to={workoutPath('sessao', session)}>
          <Play />
          Continuar treino
        </Link>
      </Button>
    </div>
  )
}

function BlockNextSteps({ steps }) {
  if (!steps?.length) return null
  return (
    <ol aria-label="Próximo passo por bloco" className="-mx-2 mt-4 divide-y divide-border/70 border-t border-border/70 pt-1">
      {steps.map((step) => (
        <li key={step.id}>
          <Link
            to={step.to}
            className="flex min-h-12 items-center gap-2.5 rounded-xl px-2 py-2.5 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
          >
            <span
              className={cn(
                'w-[3.75rem] shrink-0 text-[12px] font-bold tracking-[0.02em]',
                step.tone === 'calisthenics' ? 'text-primary' : 'text-secondary-foreground',
              )}
            >
              {step.label}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold leading-snug text-foreground">{step.subject}</span>
              <span className={cn('mt-0.5 block text-[12.5px] leading-snug', step.highlight ? 'font-semibold text-primary' : 'text-muted-foreground')}>
                {step.highlight && <ArrowUpRight className="mr-0.5 inline size-3.5 align-[-2px]" strokeWidth={2.5} aria-hidden="true" />}
                {step.rule}
                {step.status && (
                  <>
                    {' · '}
                    <span className={step.status.length <= 14 ? 'whitespace-nowrap' : undefined}>{step.status}</span>
                  </>
                )}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ol>
  )
}

function NextDayCard({ day, others, doneToday, blockSteps = null }) {
  const summary = daySummary(day)
  return (
    <div className="jf-surface rounded-3xl p-5">
      {doneToday && (
        <Link
          to={`/treino/resumo/${doneToday.id}`}
          className="-mx-2 -mt-2 mb-4 flex min-h-11 items-center gap-2 rounded-2xl bg-primary/[0.08] px-3 py-2 text-[15px]"
        >
          <CircleCheck className="size-5 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">
            <span className="font-semibold">{doneToday.dayName}</span> feito hoje
          </span>
          <span className="shrink-0 text-[13px] text-muted-foreground">Resumo</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      )}
      <div className="flex items-center gap-4">
        <BodyPair primary={summary.primary} secondary={summary.secondary} width={40} gap={4} />
        <div className="min-w-0 flex-1">
          <p className="jf-display text-[2.25rem] leading-none">{day.name}</p>
          {day.focus && <p className="mt-1.5 text-[15px] text-secondary-foreground">{day.focus}</p>}
          <DayStatsLine summary={summary} className="mt-2" />
        </div>
      </div>
      <BlockNextSteps steps={blockSteps} />
      <div className="mt-5 grid gap-2">
        {hasPlannedExercises(day) && (
          <Button asChild size="lg" className="h-14 w-full text-base">
            <Link to={`/treino/sessao/${day.id}`} state={{ start: true }}>
              <Play />
              Começar treino
            </Link>
          </Button>
        )}
        <Button asChild variant="secondary" className="w-full">
          <Link to={`/treino/dia/${day.id}`}>
            <Dumbbell />
            Ver o treino
          </Link>
        </Button>
      </div>
      {others.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
          <span className="mr-1 text-sm text-muted-foreground">Outro dia:</span>
          {others.map((other) => (
            <Link
              key={other.id}
              to={`/treino/dia/${other.id}`}
              className="jf-press inline-flex h-11 items-center gap-1 rounded-full bg-secondary px-4 text-sm font-semibold text-secondary-foreground hover:bg-secondary/70"
            >
              {other.name}
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function NoProgram({ coach, nextSkill }) {
  return (
    <EmptyState art="programa" title={coach ? 'Seu personal ainda não montou seu treino' : 'Você ainda não tem treino'} action={
      <>
        {coach ? (
          <Button asChild variant="secondary"><Link to="/treino">Ver treino</Link></Button>
        ) : (
          <Button asChild><Link to="/treino/novo"><Plus />Montar meu treino</Link></Button>
        )}
        {nextSkill && (
          <Button asChild variant="ghost">
            <Link to={`/skills/${nextSkill.id}`} aria-label={`Testar uma skill: ${nextSkill.name}`}>
              Testar uma skill <ChevronRight aria-hidden="true" />
            </Link>
          </Button>
        )}
      </>
    }>
      {coach ? `Quando ${coach} montar, o treino do dia aparece aqui.` : 'Escolha os exercícios do primeiro dia para começar seu programa.'}
    </EmptyState>
  )
}

// Treino de hoje com a rotação real (o dia depois do último feito), semana e últimos treinos.
// `between`: o que entra entre o treino do dia e o histórico (a alimentação do dia).
export function TodayTraining({ today, between = null, nextSkill, skillsView = null }) {
  const { user } = useAuth()
  const uid = user.uid
  const program = useActiveProgram(uid)
  const stats = useTrainingStats(uid)
  const active = useActiveSession(uid)
  const coaches = useHasCoach()

  const plan = resolveTodayTraining({ active, program, stats, today })
  const dayForSteps = plan.kind === 'day' ? plan.day : null
  const principalIds = principalBlockExerciseIds(dayForSteps)
  const principalStats = useExerciseStatsMany(uid, principalIds, { enabled: principalIds.length > 0 })
  const blockSteps = dayForSteps ? todayBlockSteps({ day: dayForSteps, skillsView, exerciseStatsById: principalStats.byId }) : null
  const actionable = plan.kind === 'continue' || (plan.kind === 'day' && hasPlannedExercises(plan.day))
  useEffect(() => {
    if (actionable) markStartup('today-training-action')
  }, [actionable])

  let body
  const title = plan.kind === 'day' && plan.doneToday ? 'Próximo treino' : 'Treino de hoje'
  if (plan.kind === 'continue') body = <ContinueCard session={plan.session} />
  else if (plan.kind === 'loading-session') body = <LoadingLine>Verificando se há treino em andamento</LoadingLine>
  else if (plan.kind === 'error-session') {
    const message = plan.error?.code === 'unavailable'
      ? 'Não deu para conferir se já tem um treino em andamento. Tente com sinal antes de começar outro.'
      : errorMessage(plan.error)
    body = <ErrorBlock message={message} onRetry={() => active.refetch()} />
  } else if (plan.kind === 'loading-training') body = <LoadingLine>Carregando seu treino</LoadingLine>
  else if (plan.kind === 'error-program') body = <ErrorBlock message={errorMessage(plan.error)} onRetry={() => program.refetch()} />
  else if (plan.kind === 'error-stats') body = <ErrorBlock message={errorMessage(plan.error)} onRetry={() => stats.refetch()} />
  else if (plan.kind === 'none') {
    if (coaches.data !== undefined) body = <NoProgram coach={firstName(coaches.links[0]?.personalName)} nextSkill={nextSkill} />
    else if (coaches.isError) body = <ErrorBlock message={errorMessage(coaches.error)} onRetry={() => coaches.refetch()} />
    else body = <LoadingLine>Verificando seu acompanhamento</LoadingLine>
  }
  else if (plan.kind === 'day') {
    const others = program.data.days.filter((day) => day.id !== plan.day.id)
    body = <NextDayCard day={plan.day} others={others} doneToday={plan.doneToday} blockSteps={blockSteps} />
  }

  const hasProgram = Boolean(program.data?.days?.length)
  const coach = coaches.links.find((link) => link.status === 'active') ?? coaches.links[0]
  return (
    <>
      <section aria-labelledby="today-training" className="mb-8">
        <h2 id="today-training" className="jf-display mb-4 text-[1.75rem]">
          {title}
        </h2>
        {body}
      </section>
      {stats.data && <MilestoneCard uid={uid} training={stats.data} program={program.data} today={today} coachName={coach?.personalName} />}
      {between}
      {stats.data !== undefined && (hasProgram || stats.data?.totalSessions > 0) && (
        <>
          <WeekStrip stats={stats.data} today={today} />
          <RecentSessions recent={stats.data?.recent ?? []} today={today} />
        </>
      )}
      {hasProgram && active.isSuccess && active.data === null && <RetroButton program={program.data} className="w-full" />}
    </>
  )
}
