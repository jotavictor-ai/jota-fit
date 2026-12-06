import { Link } from 'react-router'
import { ChevronRight, Trophy } from 'lucide-react'
import { TrainingStreak } from '@/features/progress/TrainingStreak'
import { formatWeekday, relativeDay, weekDays } from '@/lib/training/dates'
import { formatDuration, formatVolume } from '@/lib/training/format'
import { weekOverview } from '@/lib/training/stats'
import { cn, plural } from '@/lib/utils'

// Semana (segunda a domingo): dias treinados em ouro, hoje com contorno, sequência de semanas.
export function WeekStrip({ stats, today }) {
  const view = weekOverview(stats, weekDays(today), today)
  return (
    <section aria-labelledby="semana-titulo" className="mb-8">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="semana-titulo" className="jf-display text-[1.75rem]">
          Semana
        </h2>
        <Link to="/progresso" state={{ from: '/' }} className="-my-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Ver progresso
        </Link>
      </div>
      <div className="jf-surface rounded-3xl px-3 pb-4 pt-3">
        <TrainingStreak calendar={stats?.calendar} today={today} className="mb-3 border-b border-border/70 px-1 pb-3 pt-1" />
        <ol className="grid grid-cols-7 gap-1" aria-label="Dias desta semana">
          {view.days.map((day) => (
            <li key={day.date} className="flex flex-col items-center gap-1.5">
              <span className={cn('text-[12px]', day.today ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{formatWeekday(day.date)}</span>
              <span
                className={cn(
                  'jf-num grid size-10 place-items-center rounded-full text-[17px]',
                  day.trained && 'bg-primary text-primary-foreground',
                  !day.trained && day.today && 'text-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]',
                  !day.trained && !day.today && (day.future ? 'text-muted-foreground/80' : 'bg-secondary text-muted-foreground'),
                )}
              >
                {Number(day.date.slice(8, 10))}
              </span>
              <span className="sr-only">{day.trained ? 'treinou' : day.future ? 'ainda não chegou' : 'sem treino'}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 border-t border-border/70 px-1 pt-3 text-[14px] text-muted-foreground">
          {view.sessions ? (
            <>
              <span className="jf-num text-[16px] text-foreground">{view.sessions}</span> {view.sessions === 1 ? 'treino' : 'treinos'} ·{' '}
              {view.volumeKg > 0 && <>{formatVolume(view.volumeKg)} · </>}
              <span className="jf-num text-[16px] text-foreground">{view.sets}</span> {view.sets === 1 ? 'série' : 'séries'}
            </>
          ) : (
            'Nenhum treino nesta semana ainda.'
          )}
          {view.streak > 0 && (
            <span className="mt-1 block">
              <span className="jf-num text-[16px] text-primary">{view.streak}</span> {view.streak === 1 ? 'semana seguida' : 'semanas seguidas'} com treino
            </span>
          )}
        </p>
      </div>
    </section>
  )
}

// Últimos 3 treinos: dia, data, duração, volume e recordes. Toque abre o resumo. A data fica na segunda
// linha (nome de dia longo é cortado); sem carga (calistenia), o volume não aparece em vez de "0 kg".
export function RecentSessions({ recent, today }) {
  if (!recent.length) return null
  return (
    <section aria-labelledby="recentes-titulo" className="mb-8">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="recentes-titulo" className="jf-display text-[1.75rem]">
          Últimos treinos
        </h2>
        <Link to="/treino/historico" className="-my-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Ver histórico
        </Link>
      </div>
      <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
        {recent.slice(0, 3).map((item) => (
          <li key={item.id}>
            <Link
              to={`/treino/resumo/${item.id}`}
              className="flex min-h-[4.25rem] items-center gap-3 px-4 py-3 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{item.dayName}</span>
                <span className="mt-0.5 block text-[13px] text-muted-foreground">
                  {[relativeDay(item.date, today), item.durationSec != null ? formatDuration(item.durationSec) : null, item.volumeKg > 0 ? formatVolume(item.volumeKg) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              {item.prs > 0 && (
                <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-primary/[0.14] px-2.5 text-[13px] font-semibold text-primary">
                  <Trophy className="size-3.5" strokeWidth={2.25} aria-hidden="true" />
                  {item.prs}
                  <span className="sr-only">{plural(item.prs, 'recorde', 'recordes')}</span>
                </span>
              )}
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
