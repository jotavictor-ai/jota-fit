import { useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { CalendarPlus } from 'lucide-react'
import { Chip } from '@/components/Chip'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { hasPlannedExercises } from '@/lib/skills/ladder'
import { addDays, isDateKey, localDateKey, relativeDay } from '@/lib/training/dates'

const MAX_DAYS_BACK = 30

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

// Escolher o dia do programa e a data (até 30 dias atrás). A sessão abre em modo registro:
// sem cronômetro e sem descanso automático; concluir entra no histórico daquela data.
function RetroForm({ program, today, onDone }) {
  const navigate = useNavigate()
  const formId = useId()
  const days = program.days.filter(hasPlannedExercises)
  const [dayId, setDayId] = useState(days[0]?.id ?? null)
  const [date, setDate] = useState(addDays(today, -1))
  const [error, setError] = useState(null)
  const min = addDays(today, -MAX_DAYS_BACK)
  const quick = Array.from({ length: 7 }, (_, index) => addDays(today, -index))

  function submit(event) {
    event.preventDefault()
    if (!dayId) return setError('Escolha o treino.')
    if (!isDateKey(date) || date < min || date > today) return setError(`Escolha uma data dos últimos ${MAX_DAYS_BACK} dias.`)
    onDone()
    navigate(`/treino/sessao/${dayId}`, { state: { start: true, retroDate: date } })
  }

  const day = days.find((item) => item.id === dayId)
  return (
    <form id={formId} onSubmit={submit} noValidate>
      <fieldset>
        <legend className="text-sm font-medium text-secondary-foreground">Qual treino</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {days.map((item) => (
            <Chip key={item.id} pressed={dayId === item.id} onClick={() => setDayId(item.id)}>
              {item.name}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className="mt-6">
        <legend className="text-sm font-medium text-secondary-foreground">Quando</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {quick.map((key) => (
            <Chip key={key} pressed={date === key} onClick={() => setDate(key)}>
              {capitalize(relativeDay(key, today))}
            </Chip>
          ))}
        </div>
        <label htmlFor={`${formId}-data`} className="mt-4 block text-sm text-muted-foreground">
          Outra data (até {MAX_DAYS_BACK} dias atrás)
        </label>
        <input
          id={`${formId}-data`}
          type="date"
          min={min}
          max={today}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="mt-2 h-12 w-full rounded-xl bg-background px-4 text-base text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input))] [color-scheme:dark] focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary))] focus-visible:outline-none"
        />
      </fieldset>
      <div className="mt-3">
        <ErrorLine>{error}</ErrorLine>
      </div>
      <Button type="submit" size="lg" className="mt-2 h-14 w-full text-base" disabled={!day}>
        Registrar {day?.name ?? 'treino'} de {isDateKey(date) ? relativeDay(date, today) : '…'}
      </Button>
    </form>
  )
}

export function RetroButton({ program, className }) {
  const [open, setOpen] = useState(false)
  if (!program?.days?.some(hasPlannedExercises)) return null
  return (
    <>
      <Button variant="secondary" className={className} onClick={() => setOpen(true)}>
        <CalendarPlus />
        Registrar treino de outro dia
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Registrar outro dia" subtitle="Treinou sem o app? Registre aqui: entra no histórico daquela data.">
        {open && <RetroForm program={program} today={localDateKey()} onDone={() => setOpen(false)} />}
      </Sheet>
    </>
  )
}
