import { CircleCheck, Clock3, Lock } from 'lucide-react'
import { readSkillSummary } from '@/lib/skills/reading'
import { cn } from '@/lib/utils'

// Componente reutilizável de critério da skill com barra de progresso e quanto falta em palavras simples.
// Pode ser usado na página da skill e também na frente TREINO (ex.: card do Hoje).
export function CriterionBar({
  reading,
  skill,
  progress,
  state,
  catalog,
  coachSince,
  coachName,
  own = true,
  label = 'Para passar de degrau',
  compact = false,
  className,
  children,
}) {
  const summary = reading ?? readSkillSummary(skill, progress, { state, catalog, coachSince, coachName, own })
  if (!summary.criterionText && !summary.remainingText) return null

  const activeState = summary.state
  const isConquered = activeState === 'conquistada'
  const isWaiting = activeState === 'aguardando'
  const isBlocked = activeState === 'bloqueada'
  const isInProgress = activeState === 'em_progresso'
  const isDone = isConquered || isWaiting
  const highlightRemaining = isConquered || summary.met

  const barFillClass = isWaiting ? 'bg-primary/75' : 'bg-primary'

  return (
    <section
      aria-label={label}
      data-skill-criterion=""
      data-state={activeState ?? 'offline'}
      className={cn(
        compact ? 'rounded-2xl bg-secondary/50 p-3.5' : 'jf-surface rounded-3xl p-3.5 sm:p-5',
        className,
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        {summary.hasProgress && (
          <p
            className={cn(
              'jf-num inline-flex shrink-0 items-center gap-1 leading-none',
              compact ? 'text-[15px]' : 'text-[18px]',
              isDone || summary.percent > 0 ? 'text-primary' : 'text-muted-foreground',
            )}
          >
            {isConquered && <CircleCheck className="size-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />}
            {isWaiting && <Clock3 className="size-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />}
            {isBlocked && <Lock className="size-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />}
            <span>{summary.percent}%</span>
          </p>
        )}
      </div>

      <p className={cn('mt-1.5 font-medium leading-snug text-foreground', compact ? 'text-[14px]' : 'text-[15px]')}>
        {summary.criterionText}
      </p>

      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={summary.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={summary.remainingText}
        className={cn('overflow-hidden rounded-full bg-secondary', compact ? 'mt-2.5 h-1.5' : 'mt-2.5 h-2')}
      >
        <div
          className={cn('jf-progress-fill h-full rounded-full', barFillClass)}
          style={{ transform: `scaleX(${summary.fraction})` }}
        />
      </div>

      <div className={cn('flex items-start gap-2', compact ? 'mt-2 text-[13px]' : 'mt-2.5 text-[14px]')}>
        {highlightRemaining && (
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.3} aria-hidden="true" />
        )}
        {isWaiting && (
          <Clock3 className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.3} aria-hidden="true" />
        )}
        {isBlocked && (
          <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={2.2} aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              'leading-snug',
              highlightRemaining
                ? 'font-semibold text-primary'
                : isWaiting || isInProgress
                  ? 'font-medium text-foreground'
                  : isBlocked
                    ? 'text-secondary-foreground'
                    : 'text-muted-foreground',
            )}
          >
            {summary.remainingText}
          </p>

          {isInProgress && summary.bestText && (
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              Melhor:{' '}
              <span className="jf-num text-[14px] text-secondary-foreground">{summary.bestText}</span>
              {summary.bestDate ? ` · ${summary.bestDate}` : ''}
            </p>
          )}

          {isWaiting && summary.achievedDate && (
            <p className="mt-0.5 text-[13px] text-secondary-foreground">
              Conquistada em {summary.achievedDate}
              {summary.validationText ? `. ${summary.validationText}` : ''}
            </p>
          )}

          {isConquered && summary.validationText && (
            <p className="mt-0.5 text-[13px] text-secondary-foreground">{summary.validationText}</p>
          )}
        </div>
      </div>

      {children && <div className="mt-2.5">{children}</div>}
    </section>
  )
}
