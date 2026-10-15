import { useState } from 'react'
import { PencilLine, Star, Trash2 } from 'lucide-react'
import { Chip } from '@/components/Chip'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Stepper } from '@/components/Stepper'
import { Button } from '@/components/ui/button'
import { SLOTS, slotTo } from '@/lib/food/day'
import { formatGrams, formatKcal } from '@/lib/food/format'
import { MAX_GRAMS, MAX_SERVINGS, perOf, portionUnit, scaleFood, unitOf } from '@/lib/food/quantity'
import { cn } from '@/lib/utils'

const MEASURE = /^\s*[\d.,]+\s*(g|ml)\s*$/i
// Porção em unidade ("1 unidade", "1 fatia", "1 scoop"): o + soma uma inteira (2 ovos, não 1,5).
const UNIT = /^\s*1\s+[a-zà-ú]/i

// Porção em medida ("100 g", "200 ml") começa em gramas; em unidade ("1 fatia"), em porções.
function initialState(per, qty) {
  if (qty?.grams != null && per.grams && MEASURE.test(per.label)) return { unit: 'grams', value: qty.grams }
  if (qty?.servings != null) return { unit: 'servings', value: qty.servings }
  if (per.grams && MEASURE.test(per.label)) return { unit: 'grams', value: per.grams }
  return { unit: 'servings', value: 1 }
}

function preview(food, unit, value) {
  try {
    return scaleFood(food, unit === 'grams' ? { grams: value } : { servings: value })
  } catch {
    return null
  }
}

export function MacroPreview({ values, className }) {
  const macros = [
    ['Proteína', values?.proteinG],
    ['Carbo', values?.carbsG],
    ['Gordura', values?.fatG],
  ]
  return (
    <div className={cn('flex items-end justify-between gap-3 rounded-2xl bg-background px-4 py-3.5 shadow-[inset_0_0_0_1px_hsl(var(--border))]', className)}>
      <p className="flex items-baseline gap-1.5">
        <span className="jf-num text-[2.5rem] leading-[0.85]">{values ? formatKcal(values.kcal) : '—'}</span>
        <span className="text-sm text-muted-foreground">kcal</span>
      </p>
      <dl className="flex gap-4 text-right">
        {macros.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-[12px] text-muted-foreground">{label}</dt>
            <dd className="jf-num text-[1.25rem] leading-none">
              {value == null ? '—' : formatGrams(value)}
              <span className="ml-0.5 font-sans text-[12px] font-normal text-muted-foreground">g</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function SlotChips({ value, onChange, label = 'Refeição', className }) {
  return (
    <fieldset className={className}>
      <legend className="text-sm font-medium text-secondary-foreground">{label}</legend>
      <div className="jf-scroll-x -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
        {SLOTS.map((slot) => (
          <Chip key={slot.id} pressed={value === slot.id} onClick={() => onChange(slot.id)}>
            {slot.short}
          </Chip>
        ))}
      </div>
    </fieldset>
  )
}

// Quantidade e refeição de um alimento, macros recalculando ao vivo.
// mode 'add' (lançar), 'edit' (item já lançado: salvar ou remover) ou 'review' (texto livre: só ajusta).
function PortionForm({ food, qty, slot: initialSlot, mode, alternatives, onSwap, onSubmit, onRemove, onFavorite, onEditFood, busy, error }) {
  const per = food.per ?? perOf(food)
  const [state, setState] = useState(() => initialState(per, qty))
  const [slot, setSlot] = useState(initialSlot)
  const unitLabel = unitOf(per) === 'ml' ? 'ml' : 'Gramas'
  const values = preview({ ...food, per }, state.unit, state.value)

  function switchUnit(unit) {
    if (unit === state.unit || !per.grams) return
    const value = unit === 'grams' ? Math.round(state.value * per.grams) : Math.round((state.value / per.grams) * 100) / 100
    setState({ unit, value: Math.max(unit === 'grams' ? 1 : 0.25, value) })
  }

  const quantity = state.unit === 'grams' ? { grams: state.value } : { servings: state.value }
  // Contado em unidade: "Unidades" e "1 fatia = 25 g"; senão "Porções" e "1 porção = 100 g".
  const counted = portionUnit(per)
  const countLabel = counted ? counted.plural.charAt(0).toUpperCase() + counted.plural.slice(1) : 'Porções'
  const countHint = counted ? (per.grams ? `1 ${counted.word} = ${new Intl.NumberFormat('pt-BR').format(per.grams)} ${unitOf(per)}` : null) : `1 porção = ${per.label}`
  const submitLabel = mode === 'edit' ? 'Salvar' : mode === 'review' ? 'Pronto' : `Adicionar ${slotTo(slot)}`

  return (
    <form
      id="porcao"
      onSubmit={(event) => {
        event.preventDefault()
        if (values && !busy) onSubmit({ quantity, slot })
      }}
      noValidate
    >
      {per.grams ? (
        <div role="group" aria-label="Medida" className="flex gap-2">
          <Chip pressed={state.unit === 'servings'} onClick={() => switchUnit('servings')}>
            {countLabel}
          </Chip>
          <Chip pressed={state.unit === 'grams'} onClick={() => switchUnit('grams')}>
            {unitLabel}
          </Chip>
        </div>
      ) : null}

      <Stepper
        className="mt-4"
        label={state.unit === 'grams' ? `Quantidade em ${unitOf(per) === 'ml' ? 'ml' : 'gramas'}` : countLabel}
        value={state.value}
        onChange={(value) => setState((prev) => ({ ...prev, value }))}
        decimal
        min={state.unit === 'grams' ? 1 : UNIT.test(per.label) ? 0.5 : 0.25}
        max={state.unit === 'grams' ? MAX_GRAMS : MAX_SERVINGS}
        step={state.unit === 'grams' ? 10 : UNIT.test(per.label) ? 1 : 0.5}
        suffix={state.unit === 'grams' ? unitOf(per) : null}
        hint={state.unit === 'servings' ? countHint : null}
      />

      <MacroPreview values={values} className="mt-4" />

      {alternatives?.length > 0 && (
        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-secondary-foreground">Não é esse? Trocar por</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {alternatives.map((option) => (
              <Chip key={option.id ?? option.name} onClick={() => onSwap(option)}>
                {option.name}
              </Chip>
            ))}
          </div>
        </fieldset>
      )}

      {mode !== 'review' && <SlotChips className="mt-5" value={slot} onChange={setSlot} />}

      {(onFavorite || onEditFood) && (
        <div className="mt-5 flex flex-wrap gap-2">
          {onFavorite && (
            <Button type="button" variant="secondary" size="sm" aria-pressed={Boolean(food.favorite)} onClick={onFavorite} disabled={busy}>
              <Star className={cn(food.favorite && 'fill-primary text-primary')} />
              {food.favorite ? 'Favorito' : 'Favoritar'}
            </Button>
          )}
          {onEditFood && (
            <Button type="button" variant="secondary" size="sm" onClick={onEditFood} disabled={busy}>
              <PencilLine />
              Editar alimento
            </Button>
          )}
        </div>
      )}

      <div className="mt-3">
        <ErrorLine>{error}</ErrorLine>
      </div>

      <div className="mt-3 flex gap-2 pb-1">
        {mode === 'edit' && (
          <Button type="button" variant="danger" size="lg" className="h-14" onClick={onRemove} disabled={busy} aria-label="Remover do dia">
            <Trash2 />
          </Button>
        )}
        <Button type="submit" size="lg" className="h-14 flex-1 text-base" disabled={!values || busy}>
          {busy && <Spinner className="size-[18px] text-primary-foreground" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

// Folha de porção. `target`: { food, qty?, slot, mode, alternatives? } ou null (fechada).
export function PortionSheet({ target, onClose, ...handlers }) {
  const food = target?.food
  const per = food ? (food.per ?? perOf(food)) : null
  const subtitle = food ? [food.brand, per.label].filter(Boolean).join(' · ') : null
  return (
    <Sheet open={Boolean(target)} onClose={onClose} title={food?.name ?? ''} subtitle={subtitle}>
      {target && (
        <PortionForm
          key={`${food.id ?? food.name}-${target.mode}`}
          food={food}
          qty={target.qty}
          slot={target.slot}
          mode={target.mode ?? 'add'}
          alternatives={target.alternatives}
          {...handlers}
        />
      )}
    </Sheet>
  )
}
