import { Check, Plus, Undo2 } from 'lucide-react'
import { MuscleThumb } from '@/components/BodyMap'
import { ProgressRing } from '@/components/ProgressRing'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { exerciseState } from '@/lib/training/flow'
import { swappedName } from '@/lib/training/session'
import { groupItemsByBlock } from '@/lib/program/blocks'
import { groupPosition } from '@/lib/program/model'
import { cn } from '@/lib/utils'
import { BlockBadge, Scheme } from '../display'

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

function ExerciseRow({ exercise, list, localIndex, index, current, canChange, onGo, onUnskip }) {
  const state = exerciseState(exercise)
  const position = groupPosition(list, localIndex)
  return (
    <li className="relative">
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
              {swappedName(exercise) && <span className="block truncate">no lugar de {swappedName(exercise)}</span>}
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
}

// "Exercícios do treino": estado de cada um, ir direto, voltar a fazer um pulado, adicionar extra.
export function ExercisesSheet({ open, onClose, exercises, current, onGo, onUnskip, onAdd, canChange }) {
  const blocks = groupItemsByBlock(exercises)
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
      {blocks ? (
        <div className="divide-y divide-border/70">
          {blocks.map((group) => {
            const list = group.entries.map((entry) => entry.item)
            return (
              <section key={group.id} aria-labelledby={`sheet-bloco-${group.id}`} className="py-3 first:pt-0 last:pb-0">
                <header className="mb-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 id={`sheet-bloco-${group.id}`} className="jf-display text-[1.25rem] leading-none">
                      {group.label}
                    </h3>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">{group.description}</p>
                  </div>
                  <BlockBadge meta={group} />
                </header>
                {group.entries.length === 0 ? (
                  <p className="py-1 text-xs text-muted-foreground">Nenhum exercício neste bloco.</p>
                ) : (
                  <ol className="-mx-2">
                    {group.entries.map((entry, localIndex) => (
                      <ExerciseRow
                        key={`${entry.item.itemId}-${entry.index}`}
                        exercise={entry.item}
                        list={list}
                        localIndex={localIndex}
                        index={entry.index}
                        current={current}
                        canChange={canChange}
                        onGo={onGo}
                        onUnskip={onUnskip}
                      />
                    ))}
                  </ol>
                )}
              </section>
            )
          })}
        </div>
      ) : (
        <ol className="-mx-2">
          {exercises.map((exercise, index) => (
            <ExerciseRow
              key={`${exercise.itemId}-${index}`}
              exercise={exercise}
              list={exercises}
              localIndex={index}
              index={index}
              current={current}
              canChange={canChange}
              onGo={onGo}
              onUnskip={onUnskip}
            />
          ))}
        </ol>
      )}
    </Sheet>
  )
}
