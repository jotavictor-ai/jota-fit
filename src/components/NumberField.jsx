import { useState } from 'react'
import { cn } from '@/lib/utils'

const NUMBER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, useGrouping: false })

function parse(text) {
  const number = Number(text.replace(',', '.'))
  return text.trim() && Number.isFinite(number) ? number : null
}

// Número digitado uma vez (ano, altura, peso): campo largo com a unidade dentro, sem os botões − e +.
// O número sobe a cada tecla (o texto fica como digitado até sair do campo): enviar pelo Enter ou pelo botão
// fixo no pé nunca depende de o campo ter perdido o foco antes (no celular, nem sempre perde).
export function NumberField({ id, label, value, onChange, suffix, placeholder, decimal = false, hint, maxLength, className }) {
  const [draft, setDraft] = useState(null)
  const shown = draft ?? (value == null ? '' : NUMBER.format(value))

  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-secondary-foreground">
        {label}
      </label>
      <div className="relative mt-2">
        <input
          id={id}
          inputMode={decimal ? 'decimal' : 'numeric'}
          autoComplete="off"
          enterKeyHint="next"
          placeholder={placeholder}
          maxLength={maxLength}
          value={shown}
          aria-describedby={hint ? `${id}-dica` : undefined}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            const text = event.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, '')
            setDraft(text)
            onChange(parse(text))
          }}
          onBlur={() => setDraft(null)}
          className="jf-num h-14 w-full rounded-2xl bg-background pl-4 pr-12 text-[1.5rem] leading-none text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input))] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary))] focus-visible:outline-none"
        />
        {suffix && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{suffix}</span>}
      </div>
      {hint && (
        <p id={`${id}-dica`} className="mt-1.5 text-[13px] leading-snug text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}
