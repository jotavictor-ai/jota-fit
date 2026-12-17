import { Check, ChevronRight, Minus, Plus } from 'lucide-react'
import { parseAnswer } from '@/lib/explorer/placement'
import { INTAKE_QUIZ_GOALS, formatQuizAnswer, formatShortcutLabel } from '@/lib/intake/quiz'
import { cn } from '@/lib/utils'

const OPTION = 'jf-press flex w-full items-center gap-3 rounded-2xl px-5 py-3 text-left'
const OPTION_OFF = 'jf-surface-2 text-foreground hover:bg-secondary'
const OPTION_ON = 'bg-primary text-primary-foreground'

// Pergunta numérica do teste de 1 minuto: controle principal grande (toque ou teclado) + 4 atalhos da faixa.
export function QuizNumberStep({ question, rawValue, onChangeRaw, inputId, hintId, errorId, hasError, isLastQuestion }) {
  const parsed = parseAnswer(question.key, rawValue)
  const currentNum = parsed.ok ? parsed.value : null

  function nudge(delta) {
    const base = currentNum ?? 0
    const next = Math.max(0, Math.min(question.max, base + delta))
    onChangeRaw(String(next))
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      nudge(question.step)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      nudge(-question.step)
    }
  }

  const decDisabled = currentNum != null && currentNum <= 0
  const incDisabled = currentNum != null && currentNum >= question.max

  return (
    <div>
      <div className="jf-surface-2 rounded-3xl p-4 sm:p-5">
        <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_3.5rem] items-center gap-3">
          <button
            type="button"
            disabled={decDisabled}
            aria-label={`Diminuir ${question.shortLabel.toLowerCase()} em ${question.step}`}
            onClick={() => nudge(-question.step)}
            className="jf-surface jf-press grid size-14 shrink-0 place-items-center rounded-xl text-foreground hover:bg-secondary disabled:pointer-events-none disabled:opacity-35"
          >
            <Minus className="size-6" strokeWidth={2.25} aria-hidden="true" />
          </button>

          <div className="flex min-w-0 flex-col items-center">
            <label htmlFor={inputId} className="sr-only">
              {question.shortLabel} ({question.unitLong})
            </label>
            <input
              id={inputId}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              enterKeyHint={isLastQuestion ? 'done' : 'next'}
              value={rawValue}
              aria-invalid={hasError ? 'true' : undefined}
              aria-describedby={[hintId, errorId].filter(Boolean).join(' ')}
              onFocus={(event) => event.target.select()}
              onChange={(event) => onChangeRaw(event.target.value)}
              onKeyDown={handleKeyDown}
              className={cn(
                'jf-num w-full max-w-[6ch] rounded-2xl bg-transparent px-2 py-1 text-center text-[3.5rem] leading-[0.95] text-foreground transition-shadow duration-150 ease-out focus-visible:shadow-[inset_0_0_0_1.5px_hsl(var(--primary)/0.75)] focus-visible:outline-none sm:text-[4rem]',
                hasError && 'text-destructive',
              )}
            />
            <span aria-hidden="true" className="mt-2 text-[13px] font-medium text-muted-foreground">
              {question.unitLong}
            </span>
          </div>

          <button
            type="button"
            disabled={incDisabled}
            aria-label={`Aumentar ${question.shortLabel.toLowerCase()} em ${question.step}`}
            onClick={() => nudge(question.step)}
            className="jf-surface jf-press grid size-14 shrink-0 place-items-center rounded-xl text-foreground hover:bg-secondary disabled:pointer-events-none disabled:opacity-35"
          >
            <Plus className="size-6" strokeWidth={2.25} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div role="group" aria-label={`Atalhos para ${question.shortLabel.toLowerCase()}`} className="mt-4 grid grid-cols-4 gap-2.5">
        {question.shortcuts.map((value) => {
          const active = currentNum === value
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              aria-label={`Definir ${formatQuizAnswer(question.key, value)}`}
              onClick={() => onChangeRaw(String(value))}
              className={cn(
                'jf-press jf-num flex h-12 items-center justify-center rounded-2xl px-2 text-[1.375rem] leading-none',
                active ? OPTION_ON : OPTION_OFF,
              )}
            >
              {formatShortcutLabel(question, value)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// Escolha da meta no fim do teste: um toque só, com sugestão destacada.
export function QuizGoalStep({ selectedGoal, suggestedGoal, onPick }) {
  return (
    <div role="group" aria-label="Escolha sua meta inicial" className="grid gap-2.5">
      {INTAKE_QUIZ_GOALS.map((goal) => {
        const selected = selectedGoal === goal.key
        const suggested = suggestedGoal === goal.key
        return (
          <button
            key={goal.key}
            type="button"
            aria-pressed={selected}
            onClick={() => onPick(goal.key)}
            className={cn(OPTION, 'min-h-[3.75rem]', selected ? OPTION_ON : OPTION_OFF)}
          >
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[17px] font-semibold leading-snug">{goal.label}</span>
                {suggested && (
                  <span
                    className={cn(
                      'inline-flex h-5 items-center rounded-full px-2 text-[12px] font-semibold leading-none',
                      selected ? 'bg-primary-foreground/15 text-primary-foreground' : 'bg-primary/15 text-primary',
                    )}
                  >
                    Sugerida
                  </span>
                )}
              </span>
              <span className={cn('mt-0.5 block text-[14px] leading-snug', selected ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                {goal.hint}
              </span>
            </span>
            {selected ? (
              <Check className="size-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
          </button>
        )
      })}
    </div>
  )
}
