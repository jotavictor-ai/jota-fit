import { Link } from 'react-router'
import { ChartColumnIncreasing, History, Library, PencilLine, Play, Plus } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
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
    <section className="jf-surface rounded-3xl p-6">
      <h2 className="jf-display text-[2rem] leading-[0.95]">
        {coach ? 'Seu personal ainda não montou seu treino' : 'Monte o seu treino'}
      </h2>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {coach
          ? `Quando ${coach} montar, os dias aparecem aqui. Se quiser, monte um treino seu enquanto isso.`
          : 'Separe a semana em dias (Treino A, B, C...) e escolha os exercícios na biblioteca. Leva poucos minutos.'}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild variant={coach ? 'secondary' : 'default'}>
          <Link to="/treino/novo">
            <Plus />
            Montar meu treino
          </Link>
        </Button>
        <LibraryButton />
      </div>
    </section>
  )
}

export function TrainingPage() {
  const { user } = useAuth()
  const uid = user.uid
  const active = useActiveProgram(uid)
  const coaches = useHasCoach()
  const running = useActiveSession(uid)

  if (active.isPending || (coaches.isPending && !active.data)) {
    return (
      <>
        <PageHeader title="Treino" />
        <LoadingLine>Carregando seu treino</LoadingLine>
      </>
    )
  }

  if (active.isError) {
    return (
      <>
        <PageHeader title="Treino" />
        <ErrorBlock message={errorMessage(active.error)} onRetry={() => active.refetch()} />
      </>
    )
  }

  const program = active.data
  const activeCoach = coaches.links.find((link) => link.status === 'active') ?? coaches.links[0]

  if (!program) {
    return (
      <>
        <PageHeader title="Treino" subtitle="Sua semana de treino, dia por dia." />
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

      {running.data && (
        <Link
          to={`/treino/sessao/${running.data.dayId}`}
          className="jf-press mb-4 flex min-h-14 items-center gap-3 rounded-2xl bg-primary px-4 py-3 font-semibold text-primary-foreground"
        >
          <Play className="size-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{running.data.dayName} em andamento</span>
          <span className="shrink-0">Continuar</span>
        </Link>
      )}

      {days.length === 0 ? (
        <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">Esse programa ainda não tem dias.</p>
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
