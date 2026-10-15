import { Link } from 'react-router'
import { ChevronRight, Dumbbell, Plus } from 'lucide-react'
import { BodyPair } from '@/components/BodyMap'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { DayStatsLine } from '@/features/training/display'
import { useActiveProgram, useHasCoach } from '@/features/training/queries'
import { errorMessage } from '@/lib/errors'
import { daySummary } from '@/lib/program/model'
import { firstName } from '@/lib/utils'

// Treino de hoje = primeiro dia do programa ativo (a rotação pelos dias feitos vem com a sessão, na fase 3).
// Os outros dias ficam a um toque, para quem já fez o A ontem.
export function TodayTraining() {
  const { user } = useAuth()
  const active = useActiveProgram(user.uid)
  const coaches = useHasCoach()

  let body
  if (active.isPending) body = <LoadingLine>Carregando seu treino</LoadingLine>
  else if (active.isError) body = <ErrorBlock message={errorMessage(active.error)} onRetry={() => active.refetch()} />
  else {
    const program = active.data
    const [day, ...others] = program?.days ?? []
    if (!day) {
      const coach = firstName(coaches.links[0]?.personalName)
      body = (
        <div className="jf-surface rounded-3xl p-6">
          <p className="text-lg font-semibold">{coach ? 'Seu personal ainda não montou seu treino' : 'Você ainda não tem treino'}</p>
          <p className="mt-1 max-w-[60ch] text-muted-foreground">
            {coach ? `Quando ${coach} montar, o treino do dia aparece aqui.` : 'Monte a sua semana em dias e o treino do dia aparece aqui.'}
          </p>
          {coach ? (
            <Button asChild variant="secondary" className="mt-5">
              <Link to="/treino">Ver treino</Link>
            </Button>
          ) : (
            <Button asChild className="mt-5">
              <Link to="/treino/novo">
                <Plus />
                Montar meu treino
              </Link>
            </Button>
          )}
        </div>
      )
    } else {
      const summary = daySummary(day)
      body = (
        <div className="jf-surface rounded-3xl p-5">
          <div className="flex items-center gap-4">
            <BodyPair primary={summary.primary} secondary={summary.secondary} width={40} gap={4} />
            <div className="min-w-0 flex-1">
              <p className="jf-display text-[2.25rem] leading-none">{day.name}</p>
              {day.focus && <p className="mt-1.5 text-[15px] text-secondary-foreground">{day.focus}</p>}
              <DayStatsLine summary={summary} className="mt-2" />
            </div>
          </div>
          <Button asChild size="lg" className="mt-5 w-full">
            <Link to={`/treino/dia/${day.id}`}>
              <Dumbbell />
              Ver o treino
            </Link>
          </Button>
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
  }

  return (
    <section aria-labelledby="today-training" className="mb-8">
      <h2 id="today-training" className="jf-display mb-4 text-[1.75rem]">
        Treino de hoje
      </h2>
      {body}
    </section>
  )
}
