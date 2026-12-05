import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatDayMonth } from '@/lib/training/dates'
import { attemptLabel } from './labels'

export function TechChecklist({ items, checked, onChange }) {
  return (
    <fieldset>
      <legend className="text-[15px] font-semibold">Como foi a execução?</legend>
      {items.map((item, index) => (
        <label key={item} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
          <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={checked.includes(index)}
            onChange={(event) => onChange(event.target.checked ? [...checked, index] : checked.filter((i) => i !== index))} />
          {item}
        </label>
      ))}
    </fieldset>
  )
}

function Confirmation({ skill, entry, own, onConfirm }) {
  const saved = entry.best.checked ?? []
  const [checked, setChecked] = useState(own ? saved : [])
  const [saving, setSaving] = useState(false)
  const complete = checked.length === skill.techCheck.length
  const changed = checked.length !== saved.length || checked.some((index) => !saved.includes(index))
  async function submit() {
    setSaving(true)
    try {
      await onConfirm(entry.best, checked)
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="space-y-3">
      <p className="font-semibold text-primary">Aguardando confirmação técnica</p>
      <p className="text-sm text-secondary-foreground">{attemptLabel(skill, entry.best)} · {formatDayMonth(entry.best.date)}</p>
      <TechChecklist items={skill.techCheck} checked={checked} onChange={setChecked} />
      <Button variant="secondary" disabled={saving || (own ? !changed : !complete)} onClick={submit}>
        {own ? 'Salvar confirmação' : 'Validar a técnica e a conquista'}
      </Button>
    </div>
  )
}

export function TechConfirmation({ skill, entry, own, onConfirm }) {
  if (!skill.techCheck || !entry?.best || entry.validatedBy) return null
  const key = [skill.id, entry.best.date, entry.best.sets, entry.best.value, ...(entry.best.checked ?? [])].join('/')
  return <Confirmation key={key} skill={skill} entry={entry} own={own} onConfirm={onConfirm} />
}
