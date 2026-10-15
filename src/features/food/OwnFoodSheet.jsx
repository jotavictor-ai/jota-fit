import { useId, useState } from 'react'
import { Star, Trash2 } from 'lucide-react'
import { Chip } from '@/components/Chip'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FOOD_LIMITS, buildOwnFood, foodForm, ownFoodProblem } from '@/lib/food/foods'
import { cn } from '@/lib/utils'
import { foodErrorMessage } from './shared'

function Field({ id, label, hint, className, ...props }) {
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-secondary-foreground">
        {label}
      </label>
      <Input id={id} className="mt-2" autoComplete="off" {...props} />
      {hint && <p className="mt-1.5 text-[13px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

const NUMBER_FIELDS = [
  ['kcal', 'Calorias', 'kcal'],
  ['proteinG', 'Proteína', 'g'],
  ['carbsG', 'Carboidrato', 'g'],
  ['fatG', 'Gordura', 'g'],
  ['fiberG', 'Fibra', 'g'],
]

function OwnFoodForm({ food, note, onSave, onDelete }) {
  const formId = useId()
  const editing = Boolean(food?.id)
  const [form, setForm] = useState(() => foodForm(food ?? {}))
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)
  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }))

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
    const problem = ownFoodProblem(form)
    setError(problem)
    if (!problem) run(() => onSave(buildOwnFood(form)))
  }

  return (
    <form id={formId} onSubmit={submit} noValidate>
      {note && <p className="mb-4 rounded-2xl bg-secondary/60 px-4 py-3 text-[15px] text-secondary-foreground">{note}</p>}
      <Field id={`${formId}-nome`} label="Nome" value={form.name} maxLength={FOOD_LIMITS.name} autoCapitalize="sentences" onChange={set('name')} disabled={pending} />
      <Field
        id={`${formId}-marca`}
        className="mt-4"
        label="Marca (opcional)"
        value={form.brand}
        maxLength={FOOD_LIMITS.brand}
        onChange={set('brand')}
        disabled={pending}
      />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Field
          id={`${formId}-porcao`}
          label="Porção"
          placeholder="1 unidade"
          value={form.servingLabel}
          maxLength={FOOD_LIMITS.servingLabel}
          onChange={set('servingLabel')}
          disabled={pending}
        />
        <Field
          id={`${formId}-peso`}
          label="Peso (g ou ml)"
          inputMode="decimal"
          placeholder="opcional"
          value={form.servingGrams}
          onChange={set('servingGrams')}
          disabled={pending}
        />
      </div>
      <p className="mt-1.5 text-[13px] text-muted-foreground">Com o peso, dá para lançar em gramas.</p>

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-secondary-foreground">Valores da porção (do rótulo)</legend>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {NUMBER_FIELDS.map(([key, label, unit]) => (
            <Field
              key={key}
              id={`${formId}-${key}`}
              label={`${label} (${unit})`}
              inputMode="decimal"
              placeholder={key === 'kcal' ? '' : '0'}
              value={form[key]}
              onChange={set(key)}
              disabled={pending}
              className="[&_label]:font-normal [&_label]:text-muted-foreground"
            />
          ))}
        </div>
      </fieldset>

      {form.barcode && (
        <p className="mt-4 text-[13px] text-muted-foreground">
          Código de barras <span className="jf-tabular text-secondary-foreground">{form.barcode}</span>
        </p>
      )}

      <div className="mt-4">
        <Chip pressed={form.favorite} onClick={() => setForm((prev) => ({ ...prev, favorite: !prev.favorite }))}>
          <Star className={cn('size-4', form.favorite && 'fill-current')} aria-hidden="true" />
          Favorito
        </Chip>
      </div>

      <div className="mt-4">
        <ErrorLine>{error}</ErrorLine>
      </div>
      <Button type="submit" size="lg" className="mt-3 h-14 w-full text-base" disabled={pending}>
        {pending && <Spinner className="size-[18px] text-primary-foreground" />}
        {editing ? 'Salvar alimento' : 'Criar alimento'}
      </Button>
      {editing && onDelete && (
        <ConfirmAction
          className="mt-3 w-full"
          panelClassName="mt-3"
          icon={Trash2}
          label="Excluir alimento"
          message={`Excluir "${food.name}"? O que já foi lançado nos dias continua lá.`}
          confirmLabel="Excluir"
          pending={pending}
          onConfirm={() => run(onDelete)}
        />
      )}
    </form>
  )
}

// Alimento próprio: criar (do zero, da busca ou do código de barras) e editar. `target`: { food?, note? }.
export function OwnFoodSheet({ target, onClose, onSave, onDelete }) {
  const editing = Boolean(target?.food?.id)
  return (
    <Sheet open={Boolean(target)} onClose={onClose} title={editing ? 'Editar alimento' : 'Alimento próprio'} subtitle={editing ? null : 'Fica nos seus alimentos para lançar de novo.'}>
      {target && <OwnFoodForm key={target.food?.id ?? 'novo'} food={target.food} note={target.note} onSave={onSave} onDelete={onDelete} />}
    </Sheet>
  )
}
