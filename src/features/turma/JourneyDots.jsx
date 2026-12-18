import { Check, X } from 'lucide-react'
import { formatWeekday } from '@/lib/training/dates'
import { cn } from '@/lib/utils'

const STATE_LABEL = {
  cumprido: 'cumprido',
  hoje: 'hoje, pendente',
  falta: 'por vir',
  perdido: 'perdido',
}

// 7 bolinhas da jornada do desafio (cumprido, hoje, falta, perdido).
// Variante 'full' no destaque da pessoa; 'compact' nas linhas da classificação e no card do Hoje.
export function JourneyDots({ journey, size = 'full', className }) {
  const summary = (journey ?? [])
    .map((item) => `Dia ${item.day}: ${STATE_LABEL[item.state] ?? item.state}`)
    .join(', ')

  if (size === 'compact') {
    return (
      <div className={cn('min-w-0', className)}>
        <ol aria-hidden="true" className="flex items-center gap-1 sm:gap-1.5">
          {(journey ?? []).map((item) => (
            <li key={item.date}>
              <span
                className={cn(
                  'grid size-5 place-items-center rounded-full text-[10px] font-bold leading-none',
                  item.state === 'cumprido' && 'bg-primary text-primary-foreground',
                  item.state === 'hoje' && 'bg-primary/15 text-primary shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]',
                  item.state === 'falta' && 'bg-secondary text-muted-foreground',
                  item.state === 'perdido' && 'bg-secondary/45 text-muted-foreground/55',
                )}
              >
                {item.state === 'cumprido' ? (
                  <Check className="size-3" strokeWidth={2.75} />
                ) : item.state === 'perdido' ? (
                  <X className="size-2.5" strokeWidth={2.25} />
                ) : (
                  item.day
                )}
              </span>
            </li>
          ))}
        </ol>
        <span className="sr-only">{summary}</span>
      </div>
    )
  }

  return (
    <div className={cn('min-w-0', className)}>
      <ol aria-hidden="true" className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {(journey ?? []).map((item) => {
          const weekday = formatWeekday(item.date).slice(0, 3)
          const label = weekday.charAt(0).toUpperCase() + weekday.slice(1)
          return (
            <li key={item.date} className="flex flex-col items-center gap-1.5">
              <span
                className={cn(
                  'grid size-9 place-items-center rounded-full text-sm font-bold sm:size-10',
                  item.state === 'cumprido' &&
                    'bg-primary text-primary-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.28),0_4px_12px_-6px_hsl(var(--primary)/0.7)]',
                  item.state === 'hoje' &&
                    'bg-primary/15 text-primary shadow-[inset_0_0_0_2px_hsl(var(--primary))]',
                  item.state === 'falta' && 'bg-secondary/80 text-muted-foreground',
                  item.state === 'perdido' &&
                    'bg-card text-muted-foreground/55 shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.07)]',
                )}
              >
                {item.state === 'cumprido' ? (
                  <Check className="size-4" strokeWidth={2.75} />
                ) : item.state === 'perdido' ? (
                  <X className="size-3.5" strokeWidth={2.25} />
                ) : (
                  <span className="jf-num text-[15px]">{item.day}</span>
                )}
              </span>
              <span
                className={cn(
                  'text-[11px] leading-none',
                  item.state === 'hoje'
                    ? 'font-semibold text-primary'
                    : item.state === 'cumprido'
                      ? 'font-medium text-foreground'
                      : 'text-muted-foreground',
                )}
              >
                {item.state === 'hoje' ? 'Hoje' : label}
              </span>
            </li>
          )
        })}
      </ol>
      <span className="sr-only">{summary}</span>
    </div>
  )
}
