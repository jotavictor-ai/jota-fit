import { Check, ChevronsDown, ChevronsUpDown, Flame, Plus, Trash2, Trophy, Zap } from 'lucide-react'
import { Chip } from '@/components/Chip'
import { Stepper } from '@/components/Stepper'
import { Button } from '@/components/ui/button'
import { ASSIST_BANDS, HEIGHTS, allowsAssist, allowsHeight, assistLabel, assistText, cleanAssist, toggleBand } from '@/lib/training/assist'
import { SET_TYPE_LABELS } from '@/lib/training/metrics'
import { PR_LABELS } from '@/lib/training/records'
import { SESSION_LIMITS } from '@/lib/training/session'
import { formatSet, setParts } from '@/lib/training/format'
import { cn } from '@/lib/utils'

// Tipo da série: ícone + cor, número só na de trabalho. Toque alterna (trabalho → aquecimento → drop → falha).
const TYPE_STYLE = {
  work: { icon: null, className: 'bg-background/40 text-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--input))]' },
  warmup: { icon: Flame, className: 'bg-[hsl(208_45%_72%/0.14)] text-[hsl(208_50%_78%)]' },
  drop: { icon: ChevronsDown, className: 'bg-primary/[0.13] text-primary' },
  failure: { icon: Zap, className: 'bg-destructive/[0.13] text-destructive' },
}

// Número de cada série de trabalho (aquecimento não numera): [null, 1, 2, ...]
function workNumbers(sets) {
  let count = 0
  return sets.map((set) => (set.type === 'warmup' ? null : (count += 1)))
}

function SetTypeButton({ set, number, position, onCycle, disabled }) {
  const style = TYPE_STYLE[set.type] ?? TYPE_STYLE.work
  const Icon = style.icon
  return (
    <button
      type="button"
      onClick={onCycle}
      disabled={disabled}
      aria-label={`Série ${position}: ${SET_TYPE_LABELS[set.type] ?? 'Trabalho'}. Tocar troca o tipo.`}
      className={cn('jf-press grid size-12 shrink-0 place-items-center rounded-full disabled:opacity-60', style.className)}
    >
      {Icon ? <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" /> : <span className="jf-num text-lg leading-none">{number}</span>}
    </button>
  )
}

// No editor: o tipo escrito, com o mesmo ícone e cor (toque também alterna).
function TypePill({ set, onCycle }) {
  const style = TYPE_STYLE[set.type] ?? TYPE_STYLE.work
  const Icon = style.icon
  return (
    <button
      type="button"
      onClick={onCycle}
      aria-label={`Tipo da série: ${SET_TYPE_LABELS[set.type] ?? 'Trabalho'}. Tocar troca o tipo.`}
      className={cn('jf-press inline-flex h-12 items-center gap-2 rounded-full pl-3.5 pr-4 text-[15px] font-semibold', style.className)}
    >
      {Icon && <Icon className="size-[18px]" strokeWidth={2.25} aria-hidden="true" />}
      {SET_TYPE_LABELS[set.type] ?? 'Trabalho'}
      <ChevronsUpDown className="size-4 opacity-60" aria-hidden="true" />
    </button>
  )
}

export function PrBadge({ kinds }) {
  const label = `Recorde: ${kinds.map((kind) => PR_LABELS[kind]?.toLowerCase() ?? kind).join(', ')}`
  return (
    <span
      title={label}
      className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-primary px-2 text-[11px] font-bold tracking-[0.06em] text-primary-foreground"
    >
      <Trophy className="size-3" strokeWidth={2.5} aria-hidden="true" />
      PR
      <span className="sr-only">{label}</span>
    </span>
  )
}

function SetValues({ set, tracking }) {
  const parts = setParts(set, tracking)
  const extra = assistText(set)
  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      {parts.map((part, index) => (
        <span key={index} className="flex items-baseline gap-1 whitespace-nowrap">
          {index > 0 && part.joiner && <span className="text-muted-foreground">{part.joiner}</span>}
          <span className="jf-num text-[1.625rem] leading-none text-foreground">{part.value}</span>
          {part.unit && <span className="text-[13px] text-muted-foreground">{part.unit}</span>}
        </span>
      ))}
      {extra && <span className="min-w-0 truncate text-[13px] font-semibold text-primary/90">{extra}</span>}
    </span>
  )
}

function DoneButton({ done, current, onToggle, label }) {
  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={label}
      onClick={onToggle}
      className={cn(
        'jf-press relative grid size-14 shrink-0 place-items-center rounded-full',
        done && 'bg-primary text-primary-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.25)]',
        !done && current && 'text-primary shadow-[inset_0_0_0_2px_hsl(var(--primary))]',
        !done && !current && 'text-muted-foreground/70 shadow-[inset_0_0_0_1.5px_hsl(var(--input))]',
      )}
    >
      {!done && current && <span aria-hidden="true" className="absolute size-2 rounded-full bg-primary" />}
      <Check className="jf-check-icon size-6" data-shown={Boolean(done)} strokeWidth={3} aria-hidden="true" />
    </button>
  )
}

const LIGHT_EQUIPMENT = new Set(['Halter', 'Kettlebell', 'Elástico'])

// Steppers grandes (−/+ de 48 px) e teclado numérico. Só os campos do tipo de registro.
function SetEditor({ set, exercise, onChange }) {
  const tracking = exercise.ex.tracking
  const weightStep = LIGHT_EQUIPMENT.has(exercise.ex.equipment) ? 1 : 2.5
  const steppers = []
  if (tracking === 'weight_reps') {
    steppers.push(
      <Stepper
        key="weight"
        label="Carga"
        value={set.weightKg ?? null}
        optional
        decimal
        step={weightStep}
        max={SESSION_LIMITS.weightKg[1]}
        suffix="kg"
        onChange={(weightKg) => onChange({ weightKg })}
      />,
    )
  }
  if (tracking === 'weight_reps' || tracking === 'reps') {
    steppers.push(
      <Stepper key="reps" label="Reps" value={set.reps ?? 0} min={0} max={SESSION_LIMITS.reps[1]} onChange={(reps) => onChange({ reps })} />,
    )
  }
  if (tracking === 'duration') {
    steppers.push(
      <Stepper key="time" label="Tempo" value={set.durationSec ?? 0} min={0} max={3600} step={5} suffix="s" onChange={(durationSec) => onChange({ durationSec })} />,
    )
  }
  if (tracking === 'distance') {
    steppers.push(
      <Stepper key="distance" label="Distância" value={set.distanceM ?? 0} min={0} max={SESSION_LIMITS.distanceM[1]} step={100} suffix="m" onChange={(distanceM) => onChange({ distanceM })} />,
      <Stepper
        key="time"
        label="Tempo"
        value={set.durationSec ? Math.round(set.durationSec / 60) : null}
        optional
        max={600}
        suffix="min"
        onChange={(minutes) => onChange({ durationSec: minutes == null ? null : minutes * 60 })}
      />,
    )
  }
  const showAssist = allowsAssist(tracking) || Boolean(cleanAssist(set.assist))
  const showHeight = allowsHeight(exercise.exerciseId) || Boolean(set.height)
  return (
    <>
      <div className={cn('grid gap-3', steppers.length > 1 && 'grid-cols-2')}>{steppers}</div>
      {showAssist && <AssistPicker assist={set.assist} onChange={(assist) => onChange({ assist })} />}
      {showHeight && <HeightPicker height={set.height} onChange={(height) => onChange({ height })} />}
    </>
  )
}

// Elástico da série: um toque liga ou desliga cada um; dois ligados = combinação (médio + fino).
function AssistPicker({ assist, onChange }) {
  const current = cleanAssist(assist) ?? []
  return (
    <fieldset className="mt-3">
      <legend className="mb-2 text-[13px] font-semibold text-muted-foreground">
        Elástico{current.length > 1 ? <span className="font-normal"> · {assistLabel(current)}</span> : null}
      </legend>
      <div className="flex flex-wrap gap-2">
        <Chip pressed={current.length === 0} onClick={() => onChange(null)}>
          Sem
        </Chip>
        {ASSIST_BANDS.map((band) => (
          <Chip key={band.key} pressed={current.includes(band.key)} onClick={() => onChange(toggleBand(current, band.key))}>
            {band.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  )
}

// Até onde a barra chegou no corpo (barra explosiva). Tocar de novo na escolhida limpa.
function HeightPicker({ height, onChange }) {
  return (
    <fieldset className="mt-3">
      <legend className="mb-2 text-[13px] font-semibold text-muted-foreground">Altura da barra</legend>
      <div className="flex flex-wrap gap-2">
        {HEIGHTS.map((option) => (
          <Chip key={option.key} pressed={height === option.key} onClick={() => onChange(height === option.key ? null : option.key)}>
            {option.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  )
}

// Séries do exercício: linha compacta (tipo, valores, ✓) e, na selecionada, o editor.
export function SetList({ exercise, index, selected, onSelect, onToggle, onCycle, onChange, onAdd, onRemove }) {
  const tracking = exercise.ex.tracking
  const numbers = workNumbers(exercise.sets)
  const firstPending = exercise.sets.findIndex((set) => !set.done)
  return (
    <section aria-label="Séries">
      <ol className="space-y-2">
        {exercise.sets.map((set, setIndex) => {
          const isSelected = selected === setIndex
          const position = setIndex + 1
          const summary = formatSet(set, tracking)
          return (
            <li
              key={setIndex}
              className={cn(
                'rounded-[1.375rem] transition-colors duration-150 ease-out',
                isSelected ? 'jf-surface-2 shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.4)]' : set.done ? 'bg-primary/[0.07]' : 'bg-card',
              )}
            >
              <div className="flex items-center gap-2 p-1.5">
                <SetTypeButton set={set} number={numbers[setIndex]} position={position} onCycle={() => onCycle(index, setIndex)} />
                <button
                  type="button"
                  onClick={() => onSelect(index, isSelected ? null : setIndex)}
                  aria-expanded={isSelected}
                  aria-label={`Série ${position}: ${summary}${set.done ? ', feita' : ''}. ${isSelected ? 'Fechar ajuste' : 'Ajustar carga e repetições'}`}
                  className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 text-left"
                >
                  <SetValues set={set} tracking={tracking} />
                  {set.pr?.length > 0 && <PrBadge kinds={set.pr} />}
                </button>
                <DoneButton
                  done={set.done}
                  current={setIndex === (selected ?? firstPending)}
                  onToggle={() => onToggle(index, setIndex)}
                  label={set.done ? `Desmarcar série ${position} (${summary})` : `Marcar série ${position} como feita: ${summary}`}
                />
              </div>
              {isSelected && (
                <div className="px-3 pb-3 pt-1">
                  <SetEditor set={set} exercise={exercise} onChange={(patch) => onChange(index, setIndex, patch)} />
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <TypePill set={set} onCycle={() => onCycle(index, setIndex)} />
                    <Button variant="ghost" className="-mr-2 h-12 shrink-0 text-muted-foreground" onClick={() => onRemove(index, setIndex)}>
                      <Trash2 />
                      Remover
                    </Button>
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <Button
        variant="ghost"
        className="mt-2 h-12 w-full text-muted-foreground"
        onClick={() => onAdd(index)}
        disabled={exercise.sets.length >= SESSION_LIMITS.sets}
      >
        <Plus />
        Adicionar série
      </Button>
    </section>
  )
}
