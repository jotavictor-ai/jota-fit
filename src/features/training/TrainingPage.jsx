import { Link, useSearchParams } from 'react-router'
import { ChartColumnIncreasing, History, Library, PencilLine, Play, Plus } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { ErrorBlock } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { ALTERNATES_PATH, workoutPath } from '@/lib/program/alternates'
import { AlternatesPanel } from './AlternatesPanel'
import { errorMessage } from '@/lib/errors'
import { firstName, plural } from '@/lib/utils'
import { DayCard } from './display'
import { useActiveProgram, useActiveSession, useHasCoach } from './queries'
import { RetroButton } from './RetroSheet'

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

// Sem programa ativo: diz o que acontece e o que dá para fazer agora.
function EmptyProgram({ coachName }) {
  const coach = firstName(coachName)
  return (
    <EmptyState art="programa" title={coach ? 'Seu personal ainda não montou seu treino' : 'Monte o seu treino'} action={
      <>
        <Button asChild variant={coach ? 'secondary' : 'default'}>
          <Link to="/treino/novo"><Plus />Montar meu treino</Link>
        </Button>
        <LibraryButton />
      </>
    }>
      {coach
        ? `Quando ${coach} montar, os dias aparecem aqui. Se quiser, monte um treino seu enquanto isso.`
        : 'Escolha os dias da semana e os exercícios que vai fazer em cada um.'}
    </EmptyState>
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
  const { user } = useAuth()
  const uid = user.uid
  const { alternate, active } = useTrainingProgram(uid)
  const coaches = useHasCoach()
  const running = useActiveSession(uid)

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
        <EmptyProgram coachName={activeCoach?.personalName} />
      </>
    )
  }

  const mine = program.createdBy === uid
  // Montado por quem não acompanha mais: o aluno pode trocar por um programa dele.
  const orphan = !mine && coaches.isSuccess && !coaches.links.some((link) => link.personalUid === program.createdBy)
  const author = mine ? 'você' : program.createdByName || 'seu personal'
  const days = program.days ?? []

  return (
    <>
      <header className="mb-6 mt-4">
        <h1 className="jf-display text-[2.75rem] sm:text-5xl">{program.name}</h1>
        <p className="mt-2 text-muted-foreground">
          Montado por {author} · {plural(days.length, 'dia', 'dias')}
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

      {days.length === 0 ? (
        <EmptyState art="programa" title="Adicione o primeiro dia" action={mine ? (
          <Button asChild><Link to={`/treino/editar/${program.id}`}><Plus />Adicionar dia</Link></Button>
        ) : null}>
          Esse programa ainda não tem dias de treino.
        </EmptyState>
      ) : (
        <ul className="grid gap-3">
          {days.map((day) => (
            <li key={day.id}>
              <DayCard day={day} to={`/treino/dia/${day.id}`} />
            </li>
          ))}
        </ul>
      )}

      {!running.data && <RetroButton program={program} className="mt-6 w-full" />}
    </>
  )
}
