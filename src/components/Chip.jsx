import { cn } from '@/lib/utils'

// Botão de filtro/escolha que liga e desliga (aria-pressed). Alvo de 44 px de altura.
export function Chip({ pressed, className, children, ...props }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn(
        'jf-press inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold',
        pressed
          ? 'bg-primary text-primary-foreground'
          : 'bg-secondary text-secondary-foreground shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.04)] hover:bg-secondary/70',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
