import { Link } from 'react-router'
import { PencilLine, Play, Plus } from 'lucide-react'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import { UPPER_PRESET, UPPER_PRESET_PROGRAM_ID, workoutPath } from '@/lib/program/alternates'
import { hasPlannedExercises } from '@/lib/skills/ladder'
import { useAlternatePrograms, useLibrary } from './queries'
import { DayCard } from './display'

export function AlternatesPanel({ uid, session }) {
  const alternate = useAlternatePrograms(uid)
  const library = useLibrary()
  const programs = alternate.data ?? []
  const hasPreset = !programs.some((program) => program.id === UPPER_PRESET_PROGRAM_ID || program.name === 'Superiores completo' ||
    program.days?.some((day) => day.name === 'Superiores completo'))
  const hasExercises = library.data?.byId.has('barra-fixa-explosiva') &&
    [...library.data.byId.values()].some((exercise) => exercise.name === 'HSPU em déficit (step) com carga adicional' && exercise.tracking === 'weight_reps')

  return (
    <section aria-labelledby="alternate-title" className="grid gap-4">
      <header>
        <h2 id="alternate-title" className="jf-display text-[2rem]">Treinos alternativos</h2>
        <p className="text-muted-foreground">Monte treinos para usar quando quiser, sem mudar o programa principal.</p>
      </header>
      {alternate.isPending ? <LoadingLine>Buscando treinos alternativos</LoadingLine> : alternate.isError ?
        <ErrorBlock message={errorMessage(alternate.error)} onRetry={() => alternate.refetch()} /> : <>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="min-h-11">
              <Link to="/treino/novo?alternativo=novo"><Plus /> Novo treino alternativo</Link>
            </Button>
            {hasPreset && hasExercises && <Button asChild variant="secondary" className="min-h-11">
              <Link to={'/treino/novo?alternativo=novo&modelo=' + UPPER_PRESET}>Adicionar Superiores completo</Link>
            </Button>}
          </div>
          {programs.length === 0 && <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">Nenhum treino alternativo salvo ainda.</p>}
          {programs.map((program) => <article key={program.id} className="jf-surface grid gap-3 rounded-3xl p-4" aria-labelledby={'title-' + program.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id={'title-' + program.id} className="text-lg font-semibold">{program.name}</h3>
              <Button asChild size="sm" variant="secondary" className="min-h-11">
                <Link to={'/treino/editar/' + program.id}><PencilLine /> Editar <span className="sr-only">{program.name}</span></Link>
              </Button>
            </div>
            {program.days?.map((day) => {
              const ref = { programId: program.id, dayId: day.id }
              const current = session?.programId === program.id && session?.dayId === day.id
              return <div key={day.id} className="grid gap-2">
                <DayCard day={day} to={workoutPath('dia', ref)} />
                {hasPlannedExercises(day) && <Button asChild variant="secondary" className="min-h-11">
                  <Link to={workoutPath('sessao', ref)} state={current ? null : { start: true }}>
                    <Play /> {current ? 'Continuar' : 'Começar'} {day.name}
                  </Link>
                </Button>}
              </div>
            })}
          </article>)}
        </>}
    </section>
  )
}
