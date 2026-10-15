import { Link, useParams, useSearchParams } from 'react-router'
import { PencilLine, Play } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { daySummary } from '@/lib/program/model'
import { DayHero, ExerciseItemRow } from './display'
import { useActiveProgram } from './queries'

export function DayPage() {
  const { dayId } = useParams()
  const [params] = useSearchParams()
  const { user } = useAuth()
  // Personal vendo o treino de um aluno: ?aluno=<uid> (as regras exigem vínculo ativo).
  const alunoId = params.get('aluno')
  const owner = alunoId ?? user.uid
  const back = alunoId ? { to: `/alunos/${alunoId}`, label: 'Aluno' } : { to: '/treino', label: 'Treino' }
  const active = useActiveProgram(owner)

  if (active.isPending) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <LoadingLine>Abrindo o dia</LoadingLine>
      </>
    )
  }

  if (active.isError) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <ErrorBlock message={errorMessage(active.error)} onRetry={() => active.refetch()} />
      </>
    )
  }

  const program = active.data
  const day = program?.days?.find((item) => item.id === dayId)

  if (!day) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <h1 className="jf-display mt-4 text-[2.5rem]">Dia não encontrado</h1>
        <p className="mt-2 text-muted-foreground">O programa mudou e esse dia não existe mais. Volte e escolha outro.</p>
      </>
    )
  }

  const summary = daySummary(day)
  const query = new URLSearchParams({ dia: day.id })
  if (alunoId) query.set('aluno', alunoId)

  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>
      <header className="mb-5 mt-3">
        <h1 className="jf-display text-[2.75rem] leading-[0.95]">{day.name}</h1>
        <p className="mt-2 text-muted-foreground">
          {[day.focus, `${summary.exercises} ${summary.exercises === 1 ? 'exercício' : 'exercícios'}`, `~${summary.minutes} min`]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </header>

      <DayHero day={day} />

      {day.items.length === 0 ? (
        <p className="jf-surface mt-4 rounded-3xl px-5 py-4 text-muted-foreground">Esse dia ainda não tem exercícios.</p>
      ) : (
        <ol aria-label={`Exercícios do ${day.name}`} className="jf-surface mt-4 divide-y divide-border/70 overflow-hidden rounded-3xl">
          {day.items.map((item, index) => (
            <ExerciseItemRow
              key={item.id}
              items={day.items}
              index={index}
              to={`/treino/exercicio/${encodeURIComponent(item.exerciseId)}?${query}&item=${item.id}`}
            />
          ))}
        </ol>
      )}

      <CtaBar>
        {alunoId ? (
          <Button asChild size="lg" className="h-14 w-full rounded-2xl text-base">
            <Link to={`/treino/editar/${program.id}?aluno=${alunoId}&dia=${day.id}`}>
              <PencilLine />
              Editar este dia
            </Link>
          </Button>
        ) : (
          <Button asChild size="lg" className="h-14 w-full rounded-2xl text-base">
            <Link to={`/treino/sessao/${day.id}`}>
              <Play />
              Começar treino
            </Link>
          </Button>
        )}
      </CtaBar>
    </>
  )
}
