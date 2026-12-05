import { Button } from '@/components/ui/button'
import { ErrorBlock } from '@/components/Feedback'
import { useExerciseStats } from '@/features/training/queries'
import { errorMessage } from '@/lib/errors'
import { trainingAttempts } from '@/lib/skills/model'
import { assistLabel } from '@/lib/training/assist'
import { formatDayMonth } from '@/lib/training/dates'
import { attemptLabel } from './labels'

export function TestTrainingSets({ skill, uid, onRegister }) {
  const exercise = skill.progressions.findLast((step) => step.exercise)?.exercise
  const query = useExerciseStats(uid, exercise)
  const session = query.data?.last
  const attempts = trainingAttempts(skill, session)
  if (query.isError) return <ErrorBlock message={errorMessage(query.error)} onRetry={() => query.refetch()} />
  if (!attempts.length) return null
  return (
    <section aria-label="Séries do último treino" className="mt-4 border-t border-border/70 pt-4">
      <h2 className="text-[15px] font-semibold">Séries do último treino · {formatDayMonth(session.date)}</h2>
      <ul className="mt-1 divide-y divide-border/70">
        {attempts.map((attempt) => (
          <li key={assistLabel(attempt.assist)} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
            <span className="jf-num text-[17px]">{attemptLabel(skill, attempt)}</span>
            {onRegister && <Button variant="ghost" size="sm" className="min-h-11" aria-label={`Usar ${attemptLabel(skill, attempt)} na tentativa`} onClick={() => onRegister(attempt)}>Usar na tentativa</Button>}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function TestAttemptMarks({ skill, entry }) {
  const latest = new Map()
  for (const attempt of entry?.attempts ?? []) latest.set(assistLabel(attempt.assist), attempt)
  if (latest.size < 2 && (!latest.size || entry?.best)) return null
  return (
    <div className="mt-3">
      <p className="text-sm text-muted-foreground">Última tentativa por faixa</p>
      <ul className="mt-1 space-y-1">
        {Array.from(latest, ([band, attempt]) => <li className="jf-num text-[17px]" key={band}>{attemptLabel(skill, attempt)}</li>)}
      </ul>
    </div>
  )
}
