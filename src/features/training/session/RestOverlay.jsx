import { useEffect, useId, useRef } from 'react'
import { Check, Pause, Play } from 'lucide-react'
import { ProgressRing } from '@/components/ProgressRing'
import { Button } from '@/components/ui/button'
import { formatClock } from '@/lib/training/format'
import { formatRest, isRestDone, isRestPaused, restLeftMs, REST_STEP_SEC } from '@/lib/training/rest'
import { useNow } from './hooks'

// Descanso = estado próprio da sessão, em tela inteira (não se mistura com o contador de séries).
// Conta pelo horário de fim: tela bloqueada, outra aba ou recarregar não perdem a conta.
export function RestOverlay({ rest, controls, nextLabel, startedAt, exercises }) {
  const ref = useRef(null)
  const titleId = useId()
  const descriptionId = useId()
  const completedId = useId()
  const open = Boolean(rest)
  const now = useNow(250, open)
  const left = restLeftMs(rest, now)
  const paused = isRestPaused(rest)
  const finished = open && isRestDone(rest, now)
  const clock = startedAt ? formatClock(now - startedAt) : null
  const exercise = exercises[rest?.next?.from]
  const completed = exercise?.sets.filter((set) => set.done).length

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  // Acabou: o alarme (vibração + bip) já estava agendado para este instante; a tela volta para as séries.
  useEffect(() => {
    if (finished) controls.finished()
  }, [finished, controls])

  return (
    <dialog
      ref={ref}
      className="jf-rest"
      aria-labelledby={titleId}
      aria-describedby={completed ? `${completedId} ${descriptionId}` : descriptionId}
      onCancel={(event) => {
        event.preventDefault()
        controls.skip()
      }}
    >
      {open && (
        <div className="jf-safe-top mx-auto flex w-full max-w-[480px] flex-1 flex-col px-5">
          <div className="flex h-16 items-center justify-between">
            <h2 id={titleId} className="jf-display text-[1.875rem]">
              Descanso
            </h2>
            {clock && (
              <p className="text-sm text-muted-foreground">
                Treino <span className="jf-num text-base text-foreground">{clock}</span>
              </p>
            )}
          </div>
          <p id={descriptionId} className="sr-only">
            {`Descanso de ${formatRest(rest.totalMs)}. Vibra e toca um bip quando acabar.`}
          </p>
          {completed > 0 && (
            <div id={completedId} className="jf-surface flex items-center gap-3 rounded-2xl px-4 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                <Check aria-hidden="true" className="size-5" strokeWidth={2.5} />
              </span>
              <p className="min-w-0 text-sm text-muted-foreground">
                <strong className="block font-semibold text-foreground">{exercise.ex.name}</strong>
                {completed} de {exercise.sets.length} {exercise.sets.length === 1 ? 'série feita' : 'séries feitas'}
              </p>
            </div>
          )}

          <div className="flex flex-1 flex-col items-center justify-center py-4">
            <ProgressRing value={rest.totalMs ? left / rest.totalMs : 0} size={252} stroke={12}>
              <div className="text-center">
                <p className="jf-num text-[5.25rem] leading-none" aria-hidden="true">
                  {formatRest(left)}
                </p>
                <p className="mt-2 text-[15px] text-muted-foreground">{paused ? 'pausado' : `de ${formatRest(rest.totalMs)}`}</p>
              </div>
            </ProgressRing>
            <div className="mt-8 grid w-full grid-cols-3 gap-3">
              <Button variant="secondary" className="h-14 text-base" onClick={() => controls.adjust(-REST_STEP_SEC)} aria-label="Menos 15 segundos">
                <span className="jf-num text-xl">−15</span> s
              </Button>
              <Button variant="secondary" className="h-14 text-base" onClick={paused ? controls.resume : controls.pause}>
                {paused ? <Play /> : <Pause />}
                {paused ? 'Seguir' : 'Pausar'}
              </Button>
              <Button variant="secondary" className="h-14 text-base" onClick={() => controls.adjust(REST_STEP_SEC)} aria-label="Mais 15 segundos">
                <span className="jf-num text-xl">+15</span> s
              </Button>
            </div>
          </div>

          <div className="jf-safe-bottom pb-2">
            {nextLabel && (
              <div className="jf-surface rounded-2xl px-4 py-3">
                <p className="text-[13px] text-muted-foreground">Próximo</p>
                <p className="mt-0.5 text-[17px] font-semibold leading-snug">{nextLabel}</p>
              </div>
            )}
            <Button size="lg" className="mt-3 h-14 w-full text-base" onClick={controls.skip}>
              Pular descanso
            </Button>
          </div>
        </div>
      )}
    </dialog>
  )
}
