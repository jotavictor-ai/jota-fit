import { Link } from 'react-router'
import { BookmarkPlus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatKcal } from '@/lib/food/format'
import { formatPortion } from '@/lib/food/quantity'

// Uma refeição do dia: nome, total de kcal, "+" para lançar e os itens (nome, porção, kcal).
// Tocar no item abre a folha para mudar a quantidade, a refeição ou remover.
export function MealCard({ slot, addHref, onItem, onSaveMeal, readOnly = false }) {
  const empty = slot.items.length === 0
  const headingId = `refeicao-${slot.id}`
  return (
    <section aria-labelledby={headingId}>
      <div className="flex min-h-[3.75rem] items-center gap-3 py-2 pl-5 pr-2">
        <h3 id={headingId} className="min-w-0 flex-1 truncate text-[17px] font-semibold">
          {slot.label}
        </h3>
        {!empty && (
          <p className="shrink-0 text-[13px] text-muted-foreground">
            <span className="jf-num text-[19px] text-foreground">{formatKcal(slot.totals.kcal)}</span> kcal
          </p>
        )}
        {!readOnly && (
          <Button asChild variant={empty ? 'secondary' : 'ghost'} size="icon" className="shrink-0">
            <Link to={addHref} aria-label={`Adicionar em ${slot.label}`}>
              <Plus />
            </Link>
          </Button>
        )}
      </div>
      {!empty && (
        <ul className="divide-y divide-border/60 bg-background/30">
          {slot.items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => onItem?.(item)}
                className="flex min-h-14 w-full items-center gap-3 px-5 py-2.5 text-left transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2 disabled:hover:bg-transparent"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{item.name}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{formatPortion(item)}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground"><span className="jf-num text-lg text-foreground">{formatKcal(item.kcal)}</span> kcal</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!empty && onSaveMeal && (
        <div className="bg-background/30 px-2 pb-1">
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={onSaveMeal}>
            <BookmarkPlus />
            Salvar como refeição
          </Button>
        </div>
      )}
    </section>
  )
}
