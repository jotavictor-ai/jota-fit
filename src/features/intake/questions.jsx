import { Check, ChevronRight } from 'lucide-react'
import { Chip } from '@/components/Chip'
import { NumberField } from '@/components/NumberField'
import { Input } from '@/components/ui/input'
import { formatKgValue } from '@/lib/food/weight'
import {
  DAYS,
  DURATIONS,
  EXPERIENCES,
  FOODS,
  FOOD_NOTE_MAX,
  GOALS,
  LIMITATIONS,
  NOTE_MAX,
  SETUPS,
  SEXES,
  cleanNote,
  toggleOption,
} from '@/lib/intake/model'
import { formatDayMonth } from '@/lib/training/dates'
import { cn } from '@/lib/utils'

const OPTION = 'jf-press flex w-full items-center gap-3 rounded-2xl px-5 py-3 text-left'
const OPTION_OFF = 'jf-surface-2 text-foreground hover:bg-secondary'
const OPTION_ON = 'bg-primary text-primary-foreground'

// Opção grande (linha inteira): rótulo, apoio opcional e o check quando escolhida.
function Option({ option, selected, onClick, multi = false, advances = false }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className={cn(OPTION, 'min-h-[3.75rem]', selected ? OPTION_ON : OPTION_OFF)}>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold leading-snug">{option.label}</span>
        {option.hint && <span className={cn('mt-0.5 block text-[14px] leading-snug', selected ? 'text-primary-foreground/75' : 'text-muted-foreground')}>{option.hint}</span>}
      </span>
      {multi ? (
        <span
          aria-hidden="true"
          className={cn(
            'grid size-6 shrink-0 place-items-center rounded-full',
            selected ? 'bg-primary-foreground text-primary' : 'shadow-[inset_0_0_0_1.5px_hsl(var(--muted-foreground)/0.6)]',
          )}
        >
          {selected && <Check className="size-4" strokeWidth={3} />}
        </span>
      ) : selected ? (
        <Check className="size-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      ) : advances && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
    </button>
  )
}

function OptionList({ options, value, onPick, label }) {
  return (
    <div role="group" aria-label={label} className="grid gap-2.5">
      {options.map((option) => (
        <Option key={option.id} option={option} advances selected={value === option.id} onClick={() => onPick(option.id)} />
      ))}
    </div>
  )
}

// Número grande no botão (dias, minutos), a unidade pequena embaixo.
function NumberChoices({ values, value, unit, spoken, onPick, label, className }) {
  return (
    <div role="group" aria-label={label} className={cn('grid gap-2.5', className)}>
      {values.map((number) => {
        const selected = value === number
        return (
          <button
            key={number}
            type="button"
            aria-pressed={selected}
            aria-label={`${number} ${spoken}`}
            onClick={() => onPick(number)}
            className={cn('jf-press flex h-[5.5rem] flex-col items-center justify-center rounded-2xl', selected ? OPTION_ON : OPTION_OFF)}
          >
            <span className="jf-num text-[2.375rem] leading-none">{number}</span>
            <span className={cn('mt-1 text-[13px]', selected ? 'text-primary-foreground/75' : 'text-muted-foreground')}>{unit}</span>
          </button>
        )
      })}
    </div>
  )
}

function ChipChoices({ options, value, onToggle, none, label }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {none && (
        <Chip pressed={Array.isArray(value) && value.length === 0} onClick={none.onClick} className="h-12 px-5 text-[15px]">
          {none.label}
        </Chip>
      )}
      {options.map((option) => (
        <Chip key={option.id} pressed={value?.includes(option.id) ?? false} onClick={() => onToggle(option.id)} className="h-12 px-5 text-[15px]">
          {option.label}
        </Chip>
      ))}
    </div>
  )
}

function NoteField({ id, label, placeholder, value, max, onChange, multiline = false }) {
  const length = cleanNote(value)?.length ?? 0
  const field = multiline ? (
    <textarea
      id={id}
      rows={3}
      maxLength={max + 20}
      autoCapitalize="sentences"
      placeholder={placeholder}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      aria-describedby={`${id}-conta`}
      className="mt-2 block w-full resize-none rounded-2xl bg-background px-4 py-3 text-base leading-relaxed text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input)),inset_0_1px_2px_hsl(0_0%_0%/0.4)] transition-shadow duration-150 ease-out placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary)),inset_0_1px_2px_hsl(0_0%_0%/0.4)] focus-visible:outline-none"
    />
  ) : (
    <Input
      id={id}
      className="mt-2"
      maxLength={max + 20}
      autoCapitalize="sentences"
      placeholder={placeholder}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      aria-describedby={`${id}-conta`}
    />
  )
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-secondary-foreground">
        {label} <span className="font-normal text-muted-foreground">(opcional)</span>
      </label>
      {field}
      <p id={`${id}-conta`} className={cn('jf-tabular mt-1.5 text-right text-[13px]', length > max ? 'text-destructive' : 'text-muted-foreground')}>
        {length}/{max}
      </p>
    </div>
  )
}

// Corpo de cada pergunta. `values`: as respostas com o que foi digitado nesta tela; `set` muda sem avançar;
// `pick` responde e avança (nas de escolha única); `ctx`: { coach, last (último peso), today, id }.
export function StepBody({ step, values, set, pick, ctx }) {
  switch (step) {
    case 'objetivo':
      return <OptionList label="Objetivo" options={GOALS} value={values.goal} onPick={(goal) => pick({ goal })} />
    case 'experiencia':
      return <OptionList label="Experiência" options={EXPERIENCES} value={values.experience} onPick={(experience) => pick({ experience })} />
    case 'dias':
      return <NumberChoices label="Dias por semana" className="grid-cols-5" values={DAYS} value={values.daysPerWeek} unit="dias" spoken="dias por semana" onPick={(daysPerWeek) => pick({ daysPerWeek })} />
    case 'tempo':
      return <NumberChoices label="Tempo por treino" className="grid-cols-4" values={DURATIONS} value={values.sessionMin} unit="min" spoken="minutos por treino" onPick={(sessionMin) => pick({ sessionMin })} />
    case 'local':
      return (
        <div role="group" aria-label="Onde vai treinar" className="grid gap-2.5">
          {SETUPS.map((option) => (
            <Option key={option.id} option={option} multi selected={values.setup?.includes(option.id) ?? false} onClick={() => set({ setup: toggleOption(values.setup, option.id, SETUPS) })} />
          ))}
        </div>
      )
    case 'limitacoes':
      return (
        <>
          <ChipChoices
            label="Lesões ou limitações"
            options={LIMITATIONS}
            value={values.limitations}
            none={{ label: 'Nenhuma', onClick: () => set({ limitations: [] }) }}
            onToggle={(id) => set({ limitations: toggleOption(values.limitations, id, LIMITATIONS) })}
          />
          <div className="mt-6">
            <NoteField
              id={`${ctx.id}-limitacao`}
              label="Quer explicar melhor?"
              placeholder="Ex.: dor no joelho direito ao agachar fundo"
              value={values.limitationsNote}
              max={NOTE_MAX}
              multiline
              onChange={(limitationsNote) => set({ limitationsNote })}
            />
          </div>
        </>
      )
    case 'sobre':
      return (
        <>
          <fieldset>
            <legend className="text-sm font-medium text-secondary-foreground">Sexo</legend>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {SEXES.map((option) => (
                <Option key={option.id} option={option} selected={values.sex === option.id} onClick={() => set({ sex: option.id })} />
              ))}
            </div>
          </fieldset>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <NumberField id={`${ctx.id}-ano`} label="Ano de nascimento" placeholder="ex.: 1995" maxLength={4} value={values.birthYear} onChange={(birthYear) => set({ birthYear })} />
            <NumberField id={`${ctx.id}-altura`} label="Altura" placeholder="ex.: 175" maxLength={3} suffix="cm" value={values.heightCm} onChange={(heightCm) => set({ heightCm })} />
          </div>
        </>
      )
    case 'peso':
      return (
        <div className="grid gap-5">
          <NumberField
            id={`${ctx.id}-peso`}
            label="Peso de hoje"
            placeholder="ex.: 72,5"
            decimal
            maxLength={5}
            suffix="kg"
            value={values.weightKg}
            onChange={(weightKg) => set({ weightKg })}
            hint={ctx.last ? `Último registro: ${formatKgValue(ctx.last.weightKg)} kg, ${formatDayMonth(ctx.last.date)}.` : null}
          />
          <NumberField
            id={`${ctx.id}-desejado`}
            label={
              <>
                Peso desejado <span className="font-normal text-muted-foreground">(opcional)</span>
              </>
            }
            placeholder="se já tiver um"
            decimal
            maxLength={5}
            suffix="kg"
            value={values.targetWeightKg}
            onChange={(targetWeightKg) => set({ targetWeightKg })}
          />
        </div>
      )
    case 'alimentacao':
      return (
        <>
          <ChipChoices label="Preferências na alimentação" options={FOODS} value={values.food} onToggle={(id) => set({ food: toggleOption(values.food, id, FOODS) })} />
          {values.food?.includes('outro') && (
            <div className="mt-6">
              <NoteField id={`${ctx.id}-comida`} label="Qual?" placeholder="Ex.: vegano, alergia a amendoim" value={values.foodNote} max={FOOD_NOTE_MAX} onChange={(foodNote) => set({ foodNote })} />
            </div>
          )}
        </>
      )
    default:
      return null
  }
}
