import { useId, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

// Inteiro: ponto e vírgula são separador de milhar ("1.500" m). Decimal (carga): vírgula ou ponto decimal.
function parse(text, decimal) {
  const raw = String(text).trim()
  if (!raw) return null
  const number = Number(decimal ? raw.replace(',', '.') : raw.replace(/[.,]/g, ''))
  return Number.isFinite(number) ? number : null
}

// Sem separador de milhar no campo: "1000", não "1.000" (que voltaria lido como 1).
const NUMBER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false })

// Número grande com − e + de 44 px; o campo do meio aceita digitar (vírgula ou ponto).
// `optional`: apagar o campo deixa sem valor (ex.: carga).
export function Stepper({ label, value, onChange, min = 0, max = 999, step = 1, suffix, decimal = false, optional = false, className, hint }) {
  const id = useId()
  const [draft, setDraft] = useState(null) // texto enquanto digita

  const shown = draft ?? (value == null ? '' : NUMBER.format(value))

  function commit(next) {
    if (next == null || (optional && next <= min)) {
      onChange(optional ? null : min)
      return
    }
    const rounded = decimal ? Math.round(next * 100) / 100 : Math.round(next)
    onChange(Math.min(max, Math.max(min, rounded)))
  }

  function bump(direction) {
    if (value == null) {
      if (direction > 0) commit(Math.max(min, step))
      return
    }
    commit(value + direction * step)
  }

  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-secondary-foreground">
        {label}
      </label>
      <div className="mt-2 flex h-14 items-center rounded-2xl bg-background shadow-[inset_0_0_0_1px_hsl(var(--input))] focus-within:shadow-[inset_0_0_0_1px_hsl(var(--primary))]">
        <button
          type="button"
          className="jf-press grid size-12 shrink-0 place-items-center rounded-xl text-foreground disabled:opacity-35"
          aria-label={`Diminuir ${label.toLowerCase()}`}
          onClick={() => bump(-1)}
          disabled={value == null || value <= min}
        >
          <Minus className="size-5" aria-hidden="true" />
        </button>
        <div className="flex min-w-0 flex-1 items-baseline justify-center gap-1">
          <input
            id={id}
            inputMode={decimal ? 'decimal' : 'numeric'}
            autoComplete="off"
            enterKeyHint="done"
            value={shown}
            placeholder={optional ? '–' : undefined}
            aria-describedby={hint ? `${id}-hint` : undefined}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setDraft(event.target.value.replace(/[^\d.,]/g, ''))}
            onBlur={() => {
              if (draft != null) commit(parse(draft, decimal))
              setDraft(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
            className="jf-num min-h-10 min-w-10 bg-transparent text-center text-[1.75rem] leading-none text-foreground outline-none placeholder:text-muted-foreground"
            style={{ width: `${Math.max(2, shown.length + 1)}ch` }}
          />
          {suffix && <span className="shrink-0 text-sm text-muted-foreground">{suffix}</span>}
        </div>
        <button
          type="button"
          className="jf-press grid size-12 shrink-0 place-items-center rounded-xl text-foreground disabled:opacity-35"
          aria-label={`Aumentar ${label.toLowerCase()}`}
          onClick={() => bump(1)}
          disabled={value != null && value >= max}
        >
          <Plus className="size-5" aria-hidden="true" />
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}
