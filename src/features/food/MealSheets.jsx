import { useId, useState } from 'react'
import { PencilLine, Trash2, X } from 'lucide-react'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MEAL_NAME_MAX, buildMeal, mealProblem, slotIn } from '@/lib/food/day'
import { formatKcal } from '@/lib/food/format'
import { formatPortion } from '@/lib/food/quantity'
import { errorMessage } from '@/lib/errors'
import { plural } from '@/lib/utils'
import { SlotChips } from './PortionSheet'

function ItemLines({ items, onRemove }) {
  return (
    <ul className="divide-y divide-border/60 rounded-2xl bg-background shadow-[inset_0_0_0_1px_hsl(var(--border))]">
      {items.map((item) => (
        <li key={item.id} className="flex min-h-14 items-center gap-3 py-2 pl-4 pr-2">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-medium">{item.name}</span>
            <span className="block truncate text-[13px] text-muted-foreground">{formatPortion(item)}</span>
          </span>
          <span className="jf-num shrink-0 text-[17px]">{formatKcal(item.kcal)}</span>
          {onRemove ? (
            <Button variant="ghost" size="icon" className="shrink-0" aria-label={`Tirar ${item.name}`} onClick={() => onRemove(item.id)}>
              <X />
            </Button>
          ) : (
            <span className="w-2" />
          )}
        </li>
      ))}
    </ul>
  )
}

// "Salvar como refeição": os itens de um card do dia viram um modelo para lançar de uma vez.
export function SaveMealSheet({ slot, onClose, onSave }) {
  const formId = useId()
  const [name, setName] = useState(() => slot?.label ?? '')
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const meal = buildMeal({ name, slot: slot.id, items: slot.items })
    const problem = mealProblem(meal)
    setError(problem)
    if (problem) return
    setPending(true)
    try {
      await onSave(meal)
    } catch (err) {
      setError(errorMessage(err))
      setPending(false)
    }
  }

  return (
    <Sheet
      open={Boolean(slot)}
      onClose={onClose}
      title="Salvar como refeição"
      subtitle={slot ? `${plural(slot.items.length, 'alimento', 'alimentos')} · ${formatKcal(slot.totals.kcal)} kcal. Depois é só lançar de uma vez.` : null}
    >
      {slot && (
        <form id={formId} onSubmit={submit} noValidate>
          <label htmlFor={`${formId}-nome`} className="block text-sm font-medium text-secondary-foreground">
            Nome da refeição
          </label>
          <Input
            id={`${formId}-nome`}
            className="mt-2"
            value={name}
            maxLength={MEAL_NAME_MAX}
            autoCapitalize="sentences"
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(error)}
            disabled={pending}
          />
          <div className="mt-4">
            <ItemLines items={slot.items} />
          </div>
          <div className="mt-3">
            <ErrorLine>{error}</ErrorLine>
          </div>
          <Button type="submit" size="lg" className="mt-3 h-14 w-full text-base" disabled={pending}>
            {pending && <Spinner className="size-[18px] text-primary-foreground" />}
            Salvar refeição
          </Button>
        </form>
      )}
    </Sheet>
  )
}

function EditMeal({ meal, onCancel, onSave, onDelete }) {
  const formId = useId()
  const [name, setName] = useState(meal.name)
  const [items, setItems] = useState(meal.items)
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)

  async function run(task) {
    setPending(true)
    setError(null)
    try {
      await task()
    } catch (err) {
      setError(errorMessage(err))
      setPending(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    const next = buildMeal({ name, slot: meal.slot, items })
    const problem = mealProblem(next)
    setError(problem)
    if (!problem) run(() => onSave(next))
  }

  return (
    <form id={formId} onSubmit={submit} noValidate>
      <label htmlFor={`${formId}-nome`} className="block text-sm font-medium text-secondary-foreground">
        Nome
      </label>
      <Input id={`${formId}-nome`} className="mt-2" value={name} maxLength={MEAL_NAME_MAX} onChange={(event) => setName(event.target.value)} disabled={pending} />
      <div className="mt-4">
        <ItemLines items={items} onRemove={items.length > 1 ? (id) => setItems((prev) => prev.filter((item) => item.id !== id)) : null} />
      </div>
      <div className="mt-3">
        <ErrorLine>{error}</ErrorLine>
      </div>
      <div className="mt-3 flex gap-2">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" className="flex-1" disabled={pending}>
          {pending && <Spinner className="size-[18px] text-primary-foreground" />}
          Salvar alterações
        </Button>
      </div>
      <ConfirmAction
        className="mt-6 w-full"
        panelClassName="mt-6"
        icon={Trash2}
        label="Excluir refeição"
        message={`Excluir "${meal.name}"? O que já foi lançado nos dias continua lá.`}
        confirmLabel="Excluir"
        pending={pending}
        onConfirm={() => run(onDelete)}
      />
    </form>
  )
}

// Refeição salva: lançar na refeição escolhida (2 toques), editar ou excluir.
export function MealSheet({ meal, slot: initialSlot, onClose, onLaunch, onSave, onDelete }) {
  const [editing, setEditing] = useState(false)
  const [slot, setSlot] = useState(initialSlot)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)

  async function launch() {
    setPending(true)
    setError(null)
    try {
      await onLaunch(meal, slot)
    } catch (err) {
      setError(errorMessage(err))
      setPending(false)
    }
  }

  return (
    <Sheet
      open={Boolean(meal)}
      onClose={onClose}
      title={meal?.name ?? ''}
      subtitle={meal ? `${plural(meal.items.length, 'alimento', 'alimentos')} · ${formatKcal(meal.totals?.kcal)} kcal` : null}
    >
      {meal &&
        (editing ? (
          <EditMeal meal={meal} onCancel={() => setEditing(false)} onSave={onSave} onDelete={onDelete} />
        ) : (
          <>
            <ItemLines items={meal.items} />
            <SlotChips className="mt-5" value={slot} onChange={setSlot} label="Lançar em" />
            <div className="mt-3">
              <ErrorLine>{error}</ErrorLine>
            </div>
            <div className="mt-3 flex gap-2 pb-1">
              <Button variant="secondary" size="lg" className="h-14" onClick={() => setEditing(true)} disabled={pending} aria-label="Editar refeição">
                <PencilLine />
              </Button>
              <Button size="lg" className="h-14 flex-1 text-base" onClick={launch} disabled={pending}>
                {pending && <Spinner className="size-[18px] text-primary-foreground" />}
                Lançar {slotIn(slot)}
              </Button>
            </div>
          </>
        ))}
    </Sheet>
  )
}
