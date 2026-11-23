import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { History, PencilLine, Play } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { ALTERNATES_PATH, isAlternateProgram, workoutPath } from '@/lib/program/alternates'
import { daySummary } from '@/lib/program/model'
import { formatSet } from '@/lib/training/format'
import { topSet } from '@/lib/training/metrics'
import { DayHero, ExerciseItemRow } from './display'
import { useActiveProgram, useActiveSession, useExerciseStatsMany, useProgram } from './queries'

function lastLabel(stats, tracking) {
  const top = topSet(stats?.last?.sets)
  return top ? formatSet(top, tracking) : null
}

export function DayPage() {
  const { dayId } = useParams()
  const [params] = useSearchParams()
  const { user } = useAuth()
  // Personal vendo o treino de um aluno: ?aluno=<uid> (as regras exigem vínculo ativo).
  const alunoId = params.get('aluno')
  const owner = alunoId ?? user.uid
  const alternateId = !alunoId && isAlternateProgram(params.get('alternativo')) ? params.get('alternativo') : null
  let back = alunoId ? { to: `/alunos/${alunoId}`, label: 'Aluno' } : { to: '/treino', label: 'Treino' }
  if (alternateId) back = { to: ALTERNATES_PATH, label: 'Treinos alternativos' }
  const main = useActiveProgram(owner, { enabled: !alternateId })
  const alternate = useProgram(owner, alternateId)
  const active = alternateId ? alternate : main
  const day = active.data?.days?.find((item) => item.id === dayId)
  const exerciseIds = useMemo(() => (day?.items ?? []).map((item) => item.exerciseId), [day])
  // "última: 40 kg × 10" em cada linha: 1 leitura por exercício, do cache.
  const stats = useExerciseStatsMany(owner, exerciseIds)
  const session = useActiveSession(user.uid, { enabled: !alunoId })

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
  if (alternateId) query.set('alternativo', alternateId)
  const sessionPath = workoutPath('sessao', { programId: program.id, dayId: day.id })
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
              last={lastLabel(stats.byId[item.exerciseId], item.ex.tracking)}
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
        ) : session.data?.dayId === day.id && session.data?.programId === program.id ? (
          <Button asChild size="lg" className="h-14 w-full rounded-2xl text-base">
            <Link to={sessionPath}>
              <History />
              Continuar treino
            </Link>
          </Button>
        ) : (
          <Button asChild size="lg" className="h-14 w-full rounded-2xl text-base">
            <Link to={sessionPath} state={day.items.length ? { start: true } : null}>
              <Play />
              Começar treino
            </Link>
          </Button>
        )}
      </CtaBar>
    </>
  )
}
