import { useId, useState } from 'react'
import { Pause, Play, Trash2 } from 'lucide-react'
import { Chip } from '@/components/Chip'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { KINDS, LIMITS, MOMENTS, SCHEDULES, WEEKDAYS, supplementForm, supplementProblem } from '@/lib/supplements/model'
import { cn } from '@/lib/utils'
import { MedicationNotice } from './parts'
import { supplementErrorMessage } from './shared'

function Field({ id, label, optional = false, className, ...props }) {
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-secondary-foreground">
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (opcional)</span>}
      </label>
      <Input id={id} className="mt-2" autoComplete="off" {...props} />
    </div>
  )
}

// Uma escolha só, em chips (tipo, momento, frequência).
function Choice({ label, options, value, onChange, className }) {
  return (
    <fieldset className={className}>
      <legend className="text-sm font-medium text-secondary-foreground">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <Chip key={option.id} pressed={value === option.id} onClick={() => onChange(option.id)}>
            {option.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  )
}

// Seg a Dom, cada um liga e desliga (alvos de 44 px; 7 cabem em 390 px).
function WeekdayPicker({ value, onChange }) {
  const days = new Set(value)
  return (
    <div role="group" aria-label="Dias da semana" className="mt-3 grid grid-cols-7 gap-1.5">
      {WEEKDAYS.map((day) => {
        const on = days.has(day.id)
        return (
          <button
            key={day.id}
            type="button"
            aria-pressed={on}
            aria-label={day.long}
            onClick={() => onChange(on ? value.filter((item) => item !== day.id) : [...value, day.id])}
            className={cn(
              'jf-press grid h-11 place-items-center rounded-full text-[13px] font-semibold',
              on ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/70',
            )}
          >
            {day.short}
          </button>
        )
      })}
    </div>
  )
}

function SupplementForm({ item, onSave, onToggleActive, onDelete }) {
  const formId = useId()
  const editing = Boolean(item)
  const [form, setForm] = useState(() => supplementForm(item))
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)
  const set = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }))
  const text = (key) => (event) => set(key)(event.target.value)

  async function run(task) {
    setPending(true)
    setError(null)
    try {
      await task()
    } catch (err) {
      setError(supplementErrorMessage(err))
      setPending(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    const problem = supplementProblem(form)
    setError(problem)
    if (!problem) run(() => onSave(form))
  }

  return (
    <form id={formId} onSubmit={submit} noValidate>
      <Choice label="Tipo" options={KINDS} value={form.kind} onChange={set('kind')} />
      <Field id={`${formId}-nome`} className="mt-5" label="Nome" value={form.name} maxLength={LIMITS.name} autoCapitalize="sentences" onChange={text('name')} disabled={pending} />
      <Field
        id={`${formId}-dose`}
        className="mt-4"
        label="Dose"
        optional
        placeholder="Como está no rótulo ou na receita"
        value={form.dose}
        maxLength={LIMITS.dose}
        onChange={text('dose')}
        disabled={pending}
      />
      {form.kind === 'medicamento' && <MedicationNotice className="mt-2" />}
      <Choice className="mt-5" label="Momento do dia" options={MOMENTS} value={form.moment} onChange={set('moment')} />
      <Choice className="mt-5" label="Frequência" options={SCHEDULES} value={form.scheduleType} onChange={set('scheduleType')} />
      {form.scheduleType === 'dias' && <WeekdayPicker value={form.days} onChange={set('days')} />}
      <Field
        id={`${formId}-obs`}
        className="mt-5"
        label="Observação"
        optional
        placeholder="Ex.: junto com o café da manhã"
        value={form.note}
        maxLength={LIMITS.note}
        autoCapitalize="sentences"
        onChange={text('note')}
        disabled={pending}
      />
      <div className="mt-4">
        <ErrorLine>{error}</ErrorLine>
      </div>
      <Button type="submit" size="lg" className="mt-3 h-14 w-full text-base" disabled={pending}>
        {pending && <Spinner className="size-[18px] text-primary-foreground" />}
        {editing ? 'Salvar' : 'Cadastrar'}
      </Button>
      {editing && (
        <div className="mt-3 grid gap-3">
          <Button type="button" variant="secondary" disabled={pending} onClick={() => run(onToggleActive)}>
            {item.active ? <Pause /> : <Play />}
            {item.active ? 'Pausar' : 'Ativar de novo'}
          </Button>
          <ConfirmAction
            icon={Trash2}
            label="Excluir"
            message={`Excluir ${item.name}? Sai da lista e do histórico. Para parar só por um tempo, use Pausar.`}
            confirmLabel="Excluir"
            pending={pending}
            onConfirm={() => run(onDelete)}
          />
        </div>
      )}
    </form>
  )
}

// Cadastrar ou editar (tipo, nome, dose, momento, frequência, observação), pausar e excluir.
// `target`: { item } (item null = novo).
export function SupplementSheet({ target, onClose, onSave, onToggleActive, onDelete }) {
  const item = target?.item ?? null
  return (
    <Sheet
      open={Boolean(target)}
      onClose={onClose}
      title={item ? item.name : 'Cadastrar'}
      subtitle={item ? (item.active ? 'Editar' : 'Pausado: não aparece no Hoje') : 'Suplemento ou remédio, como você toma.'}
    >
      {target && <SupplementForm key={item?.id ?? 'novo'} item={item} onSave={onSave} onToggleActive={onToggleActive} onDelete={onDelete} />}
    </Sheet>
  )
}
