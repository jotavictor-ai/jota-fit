import { ChevronRight, Star } from 'lucide-react'
import { formatKcal } from '@/lib/food/format'
import { perOf } from '@/lib/food/quantity'
import { cn } from '@/lib/utils'

// Linha de alimento (busca, recentes, favoritos, meus alimentos): nome, marca e porção, kcal da porção.
// `detail` troca a porção padrão (ex.: a última quantidade lançada nos recentes) e `kcal` o valor.
export function FoodRow({ food, detail, kcal, onClick, className }) {
  const per = food.per ?? perOf(food)
  const sub = detail ?? [food.brand, per.label].filter(Boolean).join(' · ')
  const value = kcal ?? per.kcal
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          'flex min-h-[4.25rem] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2',
          className,
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-semibold">{food.name}</span>
            {food.favorite && <Star className="size-3.5 shrink-0 fill-primary text-primary" aria-label="favorito" />}
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{sub}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="jf-num text-[17px] leading-none">{formatKcal(value)}</span>
          <span className="ml-1 text-[12px] text-muted-foreground">kcal</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  )
}

export function FoodList({ children, label }) {
  return (
    <ul aria-label={label} className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
      {children}
    </ul>
  )
}

// Retorno curto de uma ação (lançou, copiou, salvou), lido pelo leitor de tela.
export function Flash({ children }) {
  return (
    <p role="status" aria-live="polite" className="min-h-6 text-[14px] text-secondary-foreground">
      {children}
    </p>
  )
}
