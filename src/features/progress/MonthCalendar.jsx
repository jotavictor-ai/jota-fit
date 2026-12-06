import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { calendarMonths, calendarWeeks, shortDayName } from '@/lib/reports/training'
import { formatLongDate, formatMonth } from '@/lib/training/dates'
import { cn, plural } from '@/lib/utils'

const WEEKDAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

function cellLabel(sessions) {
  const first = shortDayName(sessions[0].name)
  return sessions.length > 1 ? `${first} +${sessions.length - 1}` : first
}

// Calendário do mês (padrão FO): dia treinado em ouro com o nome curto do treino embaixo. Tocar no dia
// mostra o nome inteiro (e, para quem treinou, o resumo). As setas andam pelos meses guardados (até 12).
export function MonthCalendar({ reports, today, own }) {
  const months = calendarMonths(reports, today)
  const [picked, setPicked] = useState(null)
  const [selected, setSelected] = useState(null)
  const month = picked && months.includes(picked) ? picked : months.at(-1)
  const position = months.indexOf(month)
  const cells = calendarWeeks(reports, month, today).flat()
  const trained = cells.filter((cell) => cell.inMonth && cell.sessions.length)
  const chosen = trained.find((cell) => cell.date === selected)

  function go(step) {
    setPicked(months[position + step])
    setSelected(null)
  }

  return (
    <section aria-labelledby="calendario-titulo" className="jf-surface rounded-3xl px-3 pb-4 pt-3">
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="Mês anterior" disabled={position <= 0} onClick={() => go(-1)}>
          <ChevronLeft />
        </Button>
        <div className="min-w-0 flex-1 text-center">
          <h3 id="calendario-titulo" className="text-[15px] font-semibold">
            {formatMonth(month)}
          </h3>
          <p className="text-[13px] text-muted-foreground">{trained.length ? plural(trained.length, 'dia com treino', 'dias com treino') : 'Nenhum treino'}</p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Mês seguinte" disabled={position >= months.length - 1} onClick={() => go(1)}>
          <ChevronRight />
        </Button>
      </div>

      <div aria-hidden="true" className="mt-3 grid grid-cols-7 text-center text-[12px] text-muted-foreground">
        {WEEKDAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <ol aria-label={`Dias com treino em ${formatMonth(month).toLowerCase()}`} className="mt-1 grid grid-cols-7 gap-y-1">
        {cells.map((cell) => {
          if (!cell.inMonth) return <li key={cell.date} aria-hidden="true" />
          if (cell.sessions.length) {
            const names = cell.sessions.map((session) => session.name).join(' e ')
            return (
              <li key={cell.date} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={selected === cell.date}
                  aria-label={`${formatLongDate(cell.date)}: ${names}`}
                  onClick={() => setSelected(selected === cell.date ? null : cell.date)}
                  className={cn(
                    'jf-press flex h-[3.75rem] w-full flex-col items-center gap-1 rounded-2xl pt-1 transition-colors duration-150 ease-out',
                    selected === cell.date ? 'bg-primary/[0.14]' : 'hover:bg-secondary/60',
                  )}
                >
                  <span className={cn('jf-num grid size-8 place-items-center rounded-full bg-primary text-[15px] text-primary-foreground', cell.today && 'shadow-[0_0_0_2px_hsl(var(--card)),0_0_0_3.5px_hsl(var(--primary))]')}>
                    {cell.day}
                  </span>
                  <span className="w-full truncate px-0.5 text-center text-[11px] font-semibold leading-tight text-primary">{cellLabel(cell.sessions)}</span>
                </button>
              </li>
            )
          }
          return (
            <li key={cell.date} aria-hidden="true" className="flex h-[3.75rem] flex-col items-center pt-1">
              <span
                className={cn(
                  'jf-num grid size-8 place-items-center rounded-full text-[15px]',
                  cell.today ? 'text-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]' : cell.future ? 'text-muted-foreground/80' : 'text-secondary-foreground',
                )}
              >
                {cell.day}
              </span>
            </li>
          )
        })}
      </ol>

      {chosen && (
        <div className="mx-1 mt-2 rounded-2xl bg-secondary/60 px-4 py-3" aria-live="polite">
          <p className="text-[13px] text-muted-foreground">{capitalize(formatLongDate(chosen.date))}</p>
          <ul className="mt-1">
            {chosen.sessions.map((session) => (
              <li key={session.id}>
                {own ? (
                  <Link to={`/treino/resumo/${session.id}`} className="-mx-2 flex min-h-11 items-center gap-2 rounded-xl px-2 font-semibold hover:bg-secondary">
                    <span className="min-w-0 flex-1 truncate">{session.name}</span>
                    <span className="shrink-0 text-[13px] font-normal text-muted-foreground">Resumo</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                ) : (
                  <p className="flex min-h-9 items-center font-semibold">{session.name}</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
