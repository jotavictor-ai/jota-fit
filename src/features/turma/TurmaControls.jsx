import { useId } from 'react'
import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

// Chave acessível (44px de alvo, foco visível, movimento interrompível respeitando reduced-motion).
export function RankSwitch({ checked, onChange, disabled = false, label, description, className }) {
  const labelId = useId()
  const descId = useId()
  return (
    <div className={cn('flex items-center justify-between gap-4', className)}>
      <div className="min-w-0 flex-1">
        <span id={labelId} className="block text-[15px] font-semibold leading-snug text-foreground">
          {label}
        </span>
        {description && (
          <span id={descId} className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
            {description}
          </span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full transition-opacity duration-150 ease-out focus-visible:outline-2 disabled:opacity-50',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'relative flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors duration-150 ease-out motion-reduce:transition-none',
            checked ? 'bg-primary' : 'bg-secondary shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.08)]',
          )}
        >
          <span
            className={cn(
              'block size-5 rounded-full shadow-[0_1px_3px_hsl(0_0%_0%/0.45)] transition-transform duration-150 ease-out motion-reduce:transition-none',
              checked ? 'translate-x-5 bg-primary-foreground' : 'translate-x-0 bg-foreground',
            )}
          />
        </span>
      </button>
    </div>
  )
}

// Aviso calmo quando um limite do plano grátis é atingido. Nunca bloqueia o que já existe.
export function PlanLimitBanner({ message, className }) {
  return (
    <div className={cn('jf-surface flex flex-wrap items-center justify-between gap-3 rounded-3xl px-5 py-4', className)}>
      <p className="min-w-0 flex-1 text-[14px] leading-relaxed text-secondary-foreground">{message}</p>
      <Link
        to="/planos"
        className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-primary hover:bg-secondary/60"
      >
        Ver planos
        <ChevronRight className="size-4" aria-hidden="true" />
      </Link>
    </div>
  )
}
