import { useId, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Chip } from '@/components/Chip'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Stepper } from '@/components/Stepper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NOTE_MAX, WEIGHT_LIMITS, cleanWeight, formatKgValue, suspiciousJump } from '@/lib/food/weight'
import { addDays, formatDayMonth, relativeDay } from '@/lib/training/dates'
import { foodErrorMessage } from './shared'

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

// Registrar peso: stepper de 0,1 kg já no último valor, um toque para salvar.
// `entry`: { date, weightKg, note } para editar um registro; sem ele, registro novo (hoje por padrão).
function WeightForm({ entry, lastKg, today, onSave, onDelete }) {
  const formId = useId()
  const editing = Boolean(entry)
  const [date, setDate] = useState(entry?.date ?? today)
  const [weight, setWeight] = useState(entry?.weightKg ?? lastKg ?? null)
  // Editando sem rede e sem cópia do registro: a observação é desconhecida e fica como estava.
  const noteKnown = !editing || entry.note !== undefined
  const [note, setNote] = useState(entry?.note ?? '')
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)
  const quick = [0, -1, -2].map((offset) => addDays(today, offset))

  async function run(task) {
    setPending(true)
    setError(null)
    try {
      await task()
    } catch (err) {
      setError(foodErrorMessage(err))
      setPending(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    const weightKg = cleanWeight(weight)
    if (weightKg == null) {
      setError(`Digite o peso entre ${WEIGHT_LIMITS[0]} e ${WEIGHT_LIMITS[1]} kg.`)
      return
    }
    run(() => onSave({ date, weightKg, note: noteKnown ? note.trim() || null : undefined }))
  }

  const typed = cleanWeight(weight)
  const jump = !editing && suspiciousJump(lastKg, typed)

  return (
    <form id={formId} onSubmit={submit} noValidate>
      <Stepper label="Peso" value={weight} onChange={setWeight} min={WEIGHT_LIMITS[0]} max={WEIGHT_LIMITS[1]} step={0.1} decimal optional suffix="kg" />
      {jump && (
        <p role="status" className="mt-2 text-[14px] text-primary">
          Confere: {formatKgValue(Math.abs(typed - lastKg))} kg de diferença para o último registro ({formatKgValue(lastKg)} kg).
        </p>
      )}
      {!editing && (
        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-secondary-foreground">Quando</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {quick.map((key) => (
              <Chip key={key} pressed={date === key} onClick={() => setDate(key)}>
                {capitalize(relativeDay(key, today))}
              </Chip>
            ))}
          </div>
        </fieldset>
      )}
      <label htmlFor={`${formId}-nota`} className="mt-5 block text-sm font-medium text-secondary-foreground">
        Observação <span className="font-normal text-muted-foreground">(opcional)</span>
      </label>
      <Input
        id={`${formId}-nota`}
        className="mt-2"
        placeholder={noteKnown ? 'Ex.: em jejum' : 'Sem internet: fica a observação que já estava'}
        maxLength={NOTE_MAX}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        disabled={pending || !noteKnown}
      />
      <div className="mt-3">
        <ErrorLine>{error}</ErrorLine>
      </div>
      <Button type="submit" size="lg" className="mt-3 h-14 w-full text-base" disabled={pending}>
        {pending && <Spinner className="size-[18px] text-primary-foreground" />}
        {typed != null ? `Salvar ${formatKgValue(typed)} kg` : 'Salvar peso'}
      </Button>
      {editing && onDelete && (
        <ConfirmAction
          className="mt-3 w-full"
          panelClassName="mt-3"
          icon={Trash2}
          label="Excluir registro"
          message={`Excluir o peso de ${formatDayMonth(entry.date)}? A tendência e o ritmo são recalculados.`}
          confirmLabel="Excluir"
          pending={pending}
          onConfirm={() => run(onDelete)}
        />
      )}
    </form>
  )
}

export function WeightSheet({ open, entry, lastKg, today, onClose, onSave, onDelete }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={entry ? `Peso de ${formatDayMonth(entry.date)}` : 'Registrar peso'}
      subtitle={entry ? null : 'De preferência no mesmo horário, em jejum.'}
    >
      {open && <WeightForm key={entry?.date ?? 'novo'} entry={entry} lastKg={lastKg} today={today} onSave={onSave} onDelete={onDelete} />}
    </Sheet>
  )
}
