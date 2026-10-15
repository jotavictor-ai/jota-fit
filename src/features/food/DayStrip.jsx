import { useEffect, useRef } from 'react'
import { STRIP_WEEKS, stripStart } from '@/lib/food/day'
import { addDays, formatDayMonth, formatWeekday, weekStart } from '@/lib/training/dates'
import { cn } from '@/lib/utils'

// Faixa de dias no topo (3 semanas, rolável, uma semana por vez): hoje em destaque, dia escolhido em ouro,
// ponto nos dias com registro. Dia futuro não abre (não se lança o que ainda não comeu).
export function DayStrip({ today, selected, marked, onSelect }) {
  const scroller = useRef(null)
  const start = stripStart(today)
  const weeks = Array.from({ length: STRIP_WEEKS }, (_, week) => Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)))

  // Abre na semana do dia escolhido.
  useEffect(() => {
    const node = scroller.current
    if (!node) return
    const index = weeks.findIndex((days) => days.includes(selected))
    node.scrollTo({ left: Math.max(0, index) * node.clientWidth, behavior: 'instant' })
    // Só ao montar e quando a semana do dia escolhido muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart(selected)])

  return (
    <nav aria-label="Dias" className="jf-surface -mx-1 rounded-3xl px-1 py-2.5">
      <div ref={scroller} className="jf-scroll-x flex snap-x snap-mandatory overflow-x-auto">
        {weeks.map((days) => (
          <ol key={days[0]} className="grid w-full shrink-0 snap-start grid-cols-7 gap-1 px-2" aria-label={`Semana de ${formatDayMonth(days[0])}`}>
            {days.map((date) => {
              const future = date > today
              const isSelected = date === selected
              const isToday = date === today
              const has = Boolean(marked[date])
              return (
                <li key={date} className="flex justify-center">
                  <button
                    type="button"
                    disabled={future}
                    aria-pressed={isSelected}
                    aria-label={`${formatWeekday(date)}, ${Number(date.slice(8, 10))}${isToday ? ', hoje' : ''}${has ? ', com registro' : ''}`}
                    onClick={() => onSelect(date)}
                    className="jf-press flex h-[4.25rem] w-11 flex-col items-center justify-center gap-1 rounded-2xl disabled:opacity-40"
                  >
                    <span className={cn('text-[12px]', isSelected || isToday ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{formatWeekday(date)}</span>
                    <span
                      className={cn(
                        'jf-num grid size-9 place-items-center rounded-full text-[17px]',
                        isSelected && 'bg-primary text-primary-foreground',
                        !isSelected && isToday && 'text-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]',
                        !isSelected && !isToday && 'text-secondary-foreground',
                      )}
                    >
                      {Number(date.slice(8, 10))}
                    </span>
                    <span aria-hidden="true" className={cn('size-1 rounded-full', has ? 'bg-primary' : 'bg-transparent')} />
                  </button>
                </li>
              )
            })}
          </ol>
        ))}
      </div>
    </nav>
  )
}
