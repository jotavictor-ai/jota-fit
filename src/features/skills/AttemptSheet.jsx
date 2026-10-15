import { useId, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { Segmented } from '@/components/Segmented'
import { Sheet } from '@/components/Sheet'
import { Stepper } from '@/components/Stepper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LIMITS, formatTarget, meetsCriterion } from '@/lib/skills/model'
import { addDays } from '@/lib/training/dates'

const DAYS = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'ontem', label: 'Ontem' },
]

// O que falta para o critério ("Faltam 2 s e 1 série"), ou null se bate.
function missingText(skill, value, sets) {
  const target = skill.target
  const parts = []
  if (value < target.value) {
    const gap = target.value - value
    parts.push(skill.kind === 'hold' ? `${gap} s` : `${gap} ${gap === 1 ? 'rep' : 'reps'}`)
  }
  if (sets < target.sets) {
    const gap = target.sets - sets
    parts.push(`${gap} ${gap === 1 ? 'série' : 'séries'}`)
  }
  if (!parts.length) return null
  const plural = parts.length > 1 || !/^1 /.test(parts[0])
  return `${plural ? 'Faltam' : 'Falta'} ${parts.join(' e ')} para o critério.`
}

function AttemptForm({ skill, last, today, onSave }) {
  const noteId = useId()
  // O valor começa vazio na primeira vez (a pessoa digita o que fez); depois, o da última tentativa.
  const [value, setValue] = useState(last?.value ?? null)
  const [sets, setSets] = useState(last?.sets ?? skill.target.sets)
  const [day, setDay] = useState('hoje')
  const [note, setNote] = useState('')
  const hold = skill.kind === 'hold'
  const ready = value != null && value >= 1
  const meets = ready && meetsCriterion(skill, { value, sets })
  const missing = ready ? missingText(skill, value, sets) : null

  function submit(event) {
    event.preventDefault()
    if (!ready) return
    onSave({ date: day === 'hoje' ? today : addDays(today, -1), value, sets, note })
  }

  return (
    <form id="tentativa" onSubmit={submit} noValidate className="grid gap-5 pt-1">
      <div className="grid grid-cols-2 gap-3">
        <Stepper
          label={hold ? 'Segundos' : 'Repetições'}
          value={value}
          onChange={setValue}
          min={0}
          max={hold ? LIMITS.value.hold : LIMITS.value.reps}
          suffix={hold ? 's' : undefined}
          optional
          hint={skill.target.perSide ? 'de cada lado, por série' : 'por série'}
        />
        <Stepper label="Séries" value={sets} onChange={setSets} min={1} max={LIMITS.sets} />
      </div>
      <p role="status" aria-live="polite" className="-mt-1 flex min-h-6 items-start gap-2 text-[15px]">
        {meets ? (
          <>
            <CircleCheck className="mt-0.5 size-[18px] shrink-0 text-primary" strokeWidth={2.2} aria-hidden="true" />
            <span className="text-primary">Bate o critério. Depois de salvar, dá para marcar como conquistada.</span>
          </>
        ) : (
          <span className="text-muted-foreground">{missing ?? `Meta: ${formatTarget(skill)}.`}</span>
        )}
      </p>
      <Segmented options={DAYS} value={day} onChange={setDay} label="Quando foi" />
      <div>
        <label htmlFor={noteId} className="block text-sm font-medium text-secondary-foreground">
          Observação <span className="font-normal text-muted-foreground">(opcional)</span>
        </label>
        <Input
          id={noteId}
          className="mt-2"
          maxLength={LIMITS.note}
          autoCapitalize="sentences"
          autoComplete="off"
          placeholder="Ex.: joelho escapou no fim"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <Button type="submit" size="lg" className="h-14 w-full text-base" disabled={!ready}>
        Salvar tentativa
      </Button>
    </form>
  )
}

// Folha "Registrar tentativa": valor por série (segundos ou repetições), séries, hoje ou ontem e observação.
// Diz na hora se bate o critério. `last`: a tentativa mais recente (pré-preenche).
export function AttemptSheet({ open, skill, last, today, onClose, onSave }) {
  return (
    <Sheet open={open} onClose={onClose} title="Registrar tentativa" subtitle={skill ? `${skill.name} · meta ${formatTarget(skill)}` : null}>
      {open && skill && <AttemptForm skill={skill} last={last} today={today} onSave={onSave} />}
    </Sheet>
  )
}
