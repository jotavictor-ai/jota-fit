import { useId, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { Chip } from '@/components/Chip'
import { Segmented } from '@/components/Segmented'
import { Sheet } from '@/components/Sheet'
import { Stepper } from '@/components/Stepper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LIMITS, attemptScore, formatTarget, matchesAssist, meetsCriterion } from '@/lib/skills/model'
import { ASSIST_BANDS, ASSIST_MAX_BANDS, assistLabel, toggleBand } from '@/lib/training/assist'
import { addDays, formatDayMonth } from '@/lib/training/dates'
import { CONSEQUENCE_NOTICE } from './labels'
import { TechChecklist } from './TechChecklist'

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

function AttemptForm({ skill, last, initial, today, testNow, done, onSave }) {
  const noteId = useId()
  const previous = initial ?? last
  // O valor começa vazio na primeira vez (a pessoa digita o que fez); depois, o da última tentativa.
  const [value, setValue] = useState(previous?.value ?? null)
  const [sets, setSets] = useState(previous?.sets ?? skill.target.sets)
  const [assist, setAssist] = useState(previous?.assist ?? null)
  const [checked, setChecked] = useState([])
  const yesterday = addDays(today, -1)
  const days = DAYS.map((day) => ({ ...day, id: day.id === 'hoje' ? today : yesterday }))
  if (initial && !days.some((day) => day.id === initial.date)) days.push({ id: initial.date, label: formatDayMonth(initial.date) })
  const [day, setDay] = useState(initial?.date ?? today)
  const [note, setNote] = useState('')
  const hold = skill.kind === 'hold'
  const ready = value != null && value >= 1
  const attempt = { date: day, value, sets, note, assist, checked }
  const countMet = ready && attemptScore(skill, attempt) === 1
  const meets = ready && meetsCriterion(skill, attempt)
  const missing = ready ? missingText(skill, value, sets) : null
  const band = skill.target.assist
  let hint = missing ?? `Meta de ${formatTarget(skill)}.`
  if (!matchesAssist(skill, assist)) {
    if (!band) hint = 'Para conquistar este degrau, faça as séries sem elástico.'
    else if (band === 'any') hint = 'Para este degrau, escolha o elástico que você usou.'
    else hint = `Para este degrau, use só o elástico ${assistLabel([band])}.`
  } else if (countMet && !meets) hint = 'Você atingiu a meta. Confirme a técnica agora ou depois, no detalhe da skill.'
  else if (meets && done) hint = 'Esta tentativa entra no seu histórico.'
  else if (meets && (testNow || skill.techCheck)) hint = 'Você atingiu o critério. Salve a tentativa para registrar a conquista.'
  else if (meets) hint = 'Critério atingido. Depois de salvar, marque a skill como conquistada.'

  function submit(event) {
    event.preventDefault()
    if (!ready) return
    onSave(attempt)
  }

  return (
    <form id="tentativa" onSubmit={submit} noValidate className="grid gap-5 pt-1">
      {testNow && skill.consequence && <p className="text-sm text-secondary-foreground">{CONSEQUENCE_NOTICE}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Stepper
          label={hold ? 'Segundos' : 'Repetições'}
          value={value}
          onChange={setValue}
          min={0}
          max={hold ? LIMITS.value.hold : LIMITS.value.reps}
          suffix={hold ? 's' : undefined}
          optional
          updateOnInput
          hint={skill.target.perSide ? 'de cada lado, por série' : 'por série'}
        />
        <Stepper label="Séries" value={sets} onChange={setSets} min={1} max={LIMITS.sets} updateOnInput />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-secondary-foreground">Elástico usado nessas séries</legend>
        <div className="flex flex-wrap gap-2">
          <Chip pressed={!assist?.length} onClick={() => setAssist(null)}>Sem elástico</Chip>
          {ASSIST_BANDS.map(({ key, label }) => (
            <Chip key={key} pressed={Boolean(assist?.includes(key))} disabled={assist?.length >= ASSIST_MAX_BANDS && !assist.includes(key)}
              onClick={() => setAssist(toggleBand(assist, key))}>{label}</Chip>
          ))}
        </div>
      </fieldset>
      {skill.techCheck && countMet && <TechChecklist items={skill.techCheck} checked={checked} onChange={setChecked} />}
      <p role="status" className="-mt-1 flex min-h-6 items-start gap-2 text-[15px]">
        {meets && <CircleCheck className="mt-0.5 size-[18px] shrink-0 text-primary" aria-hidden="true" />}
        <span className={meets ? 'text-primary' : 'text-muted-foreground'}>{hint}</span>
      </p>
      <Segmented options={days} value={day} onChange={setDay} label="Quando foi" />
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
export function AttemptSheet({ open, skill, last, initial, today, testNow, done, onClose, onSave }) {
  return (
    <Sheet open={open} onClose={onClose} title={testNow ? 'Testar agora' : 'Registrar tentativa'} subtitle={skill ? `${skill.name} · meta ${formatTarget(skill)}` : null}>
      {open && skill && <AttemptForm key={skill.id} skill={skill} last={last} initial={initial} today={today} testNow={testNow} done={done} onSave={onSave} />}
    </Sheet>
  )
}
