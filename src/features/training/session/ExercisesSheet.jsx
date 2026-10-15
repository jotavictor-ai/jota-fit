import { Check, Plus, Undo2 } from 'lucide-react'
import { MuscleThumb } from '@/components/BodyMap'
import { ProgressRing } from '@/components/ProgressRing'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { exerciseState } from '@/lib/training/flow'
import { groupPosition } from '@/lib/program/model'
import { cn } from '@/lib/utils'
import { Scheme } from '../display'

function StateMark({ exercise }) {
  const state = exerciseState(exercise)
  const done = exercise.sets.filter((set) => set.done).length
  if (state === 'done') {
    return (
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
        <Check className="size-5" strokeWidth={3} aria-hidden="true" />
      </span>
    )
  }
  if (state === 'progress') {
    return (
      <ProgressRing value={done / exercise.sets.length} size={44} stroke={4}>
        <span className="jf-num text-[13px]">
          {done}/{exercise.sets.length}
        </span>
      </ProgressRing>
    )
  }
  return null
}

const STATE_TEXT = { done: 'feito', progress: 'em andamento', pending: 'por fazer', skipped: 'pulado' }

// "Exercícios do treino": estado de cada um, ir direto, voltar a fazer um pulado, adicionar extra.
export function ExercisesSheet({ open, onClose, exercises, current, onGo, onUnskip, onAdd, canChange }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Exercícios do treino"
      subtitle={`${exercises.length} ${exercises.length === 1 ? 'exercício' : 'exercícios'}`}
      footer={
        canChange && (
          <Button variant="secondary" size="lg" className="mb-1 w-full" onClick={onAdd}>
            <Plus />
            Adicionar exercício
          </Button>
        )
      }
    >
      <ol className="-mx-2">
        {exercises.map((exercise, index) => {
          const state = exerciseState(exercise)
          const position = groupPosition(exercises, index)
          return (
            <li key={`${exercise.itemId}-${index}`} className="relative">
              {position && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute left-[3px] w-[3px] rounded-full bg-primary/70',
                    position === 'start' && 'bottom-0 top-1/2',
                    position === 'middle' && 'inset-y-0',
                    position === 'end' && 'bottom-1/2 top-0',
                  )}
                />
              )}
              <div className={cn('flex items-center gap-2 rounded-2xl pr-1', index === current && 'bg-secondary/70')}>
                <button
                  type="button"
                  onClick={() => onGo(index)}
                  aria-current={index === current ? 'step' : undefined}
                  className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3 py-2 pl-3 text-left"
                >
                  <MuscleThumb view={exercise.ex.view} focus={exercise.ex.focus} primary={exercise.ex.primary} secondary={exercise.ex.secondary} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className={cn('line-clamp-2 font-semibold leading-snug', state === 'skipped' && 'text-muted-foreground line-through')}>
                      {exercise.ex.name}
                    </span>
                    <span className="mt-1 block text-[13px] text-muted-foreground">
                      {state === 'skipped' ? 'Pulado' : <Scheme item={{ ex: exercise.ex, ...exercise.target, sets: exercise.sets.length }} />}
                      {exercise.swappedFrom && <span className="block truncate">no lugar de {exercise.swappedFrom.name}</span>}
                    </span>
                    <span className="sr-only">, {STATE_TEXT[state]}</span>
                  </span>
                </button>
                {state === 'skipped' && canChange ? (
                  <Button variant="ghost" size="sm" onClick={() => onUnskip(index)}>
                    <Undo2 />
                    Fazer
                  </Button>
                ) : (
                  <StateMark exercise={exercise} />
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </Sheet>
  )
}
