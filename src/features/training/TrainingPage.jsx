import { lazy, Suspense, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowRightLeft, ChartColumnIncreasing, History, Library, PencilLine, Play, Plus } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { ALTERNATES_PATH, workoutPath } from '@/lib/program/alternates'
import { BLOCK_META, TRAINING_BLOCKS, programHasBlocks } from '@/lib/program/blocks'
import { AlternatesPanel } from './AlternatesPanel'
import { errorMessage } from '@/lib/errors'
import { firstName, plural } from '@/lib/utils'
import { BlockBadge, DayCard } from './display'
import { useActiveProgram, useActiveSession, useHasCoach } from './queries'
import { RetroButton } from './RetroSheet'

const PlanPicker = lazy(() => import('./PlanPicker').then((module) => ({ default: module.PlanPicker })))
const PlanPickerSheet = lazy(() => import('./PlanPicker').then((module) => ({ default: module.PlanPickerSheet })))

function LibraryButton() {
  return (
    <Button asChild variant="secondary" size="sm">
      <Link to="/treino/biblioteca">
        <Library />
        Biblioteca
      </Link>
    </Button>
  )
}

function HistoryButton() {
  return (
    <Button asChild variant="secondary" size="sm">
      <Link to="/treino/historico">
        <History />
        Histórico
      </Link>
    </Button>
  )
}

function ProgressButton() {
  return (
    <Button asChild variant="secondary" size="sm">
      <Link to="/progresso" state={{ from: '/treino' }}>
        <ChartColumnIncreasing />
        Progresso
      </Link>
    </Button>
  )
}

// Sem programa ativo: planos prontos em 2 toques (sem personal) e opção de montar do zero.
function EmptyProgram({ uid, author, coachName }) {
  const coach = firstName(coachName)
  if (coach) {
    return (
      <EmptyState art="programa" title="Seu personal ainda não montou seu treino" action={
        <>
          <Button asChild variant="secondary">
            <Link to="/treino/novo"><Plus />Montar meu treino</Link>
          </Button>
          <LibraryButton />
        </>
      }>
        {`Quando ${coach} montar, os dias aparecem aqui. Se quiser, monte um treino seu enquanto isso.`}
      </EmptyState>
    )
  }
  return (
    <div className="space-y-4">
      <section aria-labelledby="monte-treino-titulo">
        <Suspense fallback={<LoadingLine>Carregando planos prontos</LoadingLine>}>
          <PlanPicker
            uid={uid}
            author={author}
            headingId="monte-treino-titulo"
            heading="Monte o seu treino"
            onApplied={() => window.scrollTo?.({ top: 0 })}
          />
        </Suspense>
      </section>
      <div className="jf-surface flex flex-wrap items-center justify-between gap-3 rounded-3xl px-5 py-4">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Prefere montar do zero?</p>
          <p className="mt-0.5 text-sm text-muted-foreground">Escolha os dias e os exercícios um por um.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary" size="sm">
            <Link to="/treino/novo"><Plus />Montar meu treino</Link>
          </Button>
          <LibraryButton />
        </div>
      </div>
    </div>
  )
}

function TrainingTabs({ alternate = false }) {
  const style = 'jf-press inline-flex min-h-11 items-center rounded-xl px-3 py-2 text-sm font-semibold'
  const current = ' bg-primary text-primary-foreground'
  return <nav aria-label="Seções de treino" className="mb-5 flex flex-wrap gap-2">
    <Link to="/treino" aria-current={alternate ? undefined : 'page'} className={style + (alternate ? '' : current)}>Programa principal</Link>
    <Link to={ALTERNATES_PATH} aria-current={alternate ? 'page' : undefined} className={style + (alternate ? current : '')}>Treinos alternativos</Link>
  </nav>
}

function TrainingSkeleton() {
  return <div role="status" aria-label="Carregando seu treino" className="space-y-4">
    <span className="sr-only">Carregando seu treino</span>
    <div aria-hidden="true" className="motion-safe:animate-pulse">
      <div className="mb-3 h-9 w-2/3 rounded-xl bg-secondary" />
      <div className="mb-6 h-4 w-1/2 rounded-lg bg-secondary" />
      {[0, 1].map((item) => <div key={item} className="jf-surface mb-3 flex h-28 items-center gap-4 rounded-3xl p-4">
        <div className="h-16 w-12 shrink-0 rounded-xl bg-secondary" />
        <div className="flex-1 space-y-3">
          <div className="h-6 w-2/3 rounded-lg bg-secondary" />
          <div className="h-4 w-4/5 rounded-lg bg-secondary" />
        </div>
      </div>)}
    </div>
  </div>
}

function RunningWorkout({ session }) {
  if (!session) return null
  return <Link to={workoutPath('sessao', session)} className="jf-press mb-4 flex min-h-14 items-center gap-3 rounded-2xl bg-primary px-4 py-3 font-semibold text-primary-foreground">
    <Play className="size-5 shrink-0" aria-hidden="true" />
    <span className="min-w-0 flex-1 truncate">{session.dayName} em andamento</span>
    <span className="shrink-0">Continuar</span>
  </Link>
}

function useTrainingProgram(uid) {
  const [params] = useSearchParams()
  const alternate = params.get('aba') === 'alternativos'
  const active = useActiveProgram(uid, { enabled: !alternate })
  return { alternate, active }
}

export function OpeningQueries({ uid }) {
  useTrainingProgram(uid)
  return null
}

export function TrainingPage() {
  const { user, profile } = useAuth()
  const uid = user.uid
  const author = { uid, name: profile?.name ?? '' }
  const { alternate, active } = useTrainingProgram(uid)
  const coaches = useHasCoach()
  const running = useActiveSession(uid)
  const [plansOpen, setPlansOpen] = useState(false)

  if (alternate) return <><PageHeader title="Treino" /><TrainingTabs alternate /><RunningWorkout session={running.data} /><AlternatesPanel uid={uid} session={running.data} /></>

  const needsCoach = active.data === null && coaches.data === undefined
  const failed = active.isError && active.data === undefined ? active : needsCoach && coaches.isError ? coaches : null
  if (failed) {
    return (
      <>
        <PageHeader title="Treino" />
        <TrainingTabs />
        <ErrorBlock message={errorMessage(failed.error)} onRetry={() => failed.refetch()} />
      </>
    )
  }

  if (active.isPending || (needsCoach && coaches.isPending)) {
    return (
      <>
        <PageHeader title="Treino" />
        <TrainingTabs />
        <TrainingSkeleton />
      </>
    )
  }

  const program = active.data
  const activeCoach = coaches.links.find((link) => link.status === 'active') ?? coaches.links[0]

  if (!program) {
    return (
      <>
        <PageHeader title="Treino" subtitle="Sua semana de treino, dia por dia." />
        <TrainingTabs />
        <RunningWorkout session={running.data} />
        <EmptyProgram uid={uid} author={author} coachName={activeCoach?.personalName} />
      </>
    )
  }

  const mine = program.createdBy === uid
  // Montado por quem não acompanha mais: o aluno pode trocar por um programa dele.
  const orphan = !mine && coaches.isSuccess && !coaches.links.some((link) => link.personalUid === program.createdBy)
  const authorLabel = mine ? 'você' : program.createdByName || 'seu personal'
  const days = program.days ?? []
  const blocked = programHasBlocks(program)
  const canSwitchPlan = orphan || (mine && (Boolean(program.plan) || blocked))

  return (
    <>
      <header className="mb-6 mt-4">
        <h1 className="jf-display text-[2.75rem] sm:text-5xl">{program.name}</h1>
        <p className="mt-2 text-muted-foreground">
          Montado por {authorLabel} · {plural(days.length, 'dia', 'dias')}
          {program.goal ? ` · ${program.goal}` : ''}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <ProgressButton />
          <HistoryButton />
          <LibraryButton />
          {mine && (
            <Button asChild variant="secondary" size="sm">
              <Link to={`/treino/editar/${program.id}`}>
                <PencilLine />
                Editar programa
              </Link>
            </Button>
          )}
          {canSwitchPlan && (
            <Button variant="secondary" size="sm" onClick={() => setPlansOpen(true)}>
              <ArrowRightLeft />
              Trocar plano
            </Button>
          )}
          {orphan && (
            <Button asChild variant="secondary" size="sm">
              <Link to="/treino/novo">
                <Plus />
                Montar meu treino
              </Link>
            </Button>
          )}
        </div>
      </header>

      <TrainingTabs />
      <RunningWorkout session={running.data} />

      {blocked && days.length > 0 && (
        <section aria-label="Estrutura dos 4 blocos" className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {TRAINING_BLOCKS.map((id) => {
            const meta = BLOCK_META[id]
            return (
              <div key={id} className="jf-surface min-w-0 rounded-2xl px-3.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="jf-display text-[1.25rem] leading-none">{meta.label}</span>
                  <BlockBadge meta={meta} className="h-5 px-2 text-[10px]" />
                </div>
                <p className="mt-1.5 text-[12px] leading-snug text-muted-foreground">{meta.description}</p>
              </div>
            )
          })}
        </section>
      )}

      {days.length === 0 ? (
        <EmptyState art="programa" title="Adicione o primeiro dia" action={mine ? (
          <Button asChild><Link to={`/treino/editar/${program.id}`}><Plus />Adicionar dia</Link></Button>
        ) : null}>
          Esse programa ainda não tem dias de treino.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3">
          {days.map((day) => (
            <li key={day.id} className="min-w-0">
              <DayCard day={day} to={`/treino/dia/${day.id}`} />
            </li>
          ))}
        </ul>
      )}

      {!running.data && <RetroButton program={program} className="mt-6 w-full" />}

      {plansOpen && (
        <Suspense fallback={null}>
          <PlanPickerSheet
            open={plansOpen}
            onClose={() => setPlansOpen(false)}
            uid={uid}
            author={author}
            currentPlanId={program.plan ?? null}
          />
        </Suspense>
      )}
    </>
  )
}
