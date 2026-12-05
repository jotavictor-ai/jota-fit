import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GLASS_ML } from '@/lib/food/day'
import { formatMl } from '@/lib/food/format'
import { cn } from '@/lib/utils'

// Meta grande quebra em duas linhas; acima de 20 copos, o resto vira "+N".
const MAX_GLASSES = 20

// Copo desenhado (SVG próprio): cheio em ouro, vazio só no contorno.
function Glass({ full }) {
  return (
    <svg viewBox="0 0 20 28" className="h-7 w-5 shrink-0" aria-hidden="true">
      <path
        d="M2.5 2.5h15l-2.1 22.2a1.5 1.5 0 0 1-1.5 1.3H6.1a1.5 1.5 0 0 1-1.5-1.3Z"
        fill={full ? 'hsl(var(--primary))' : 'none'}
        stroke={full ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground) / 0.55)'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// Copos de 250 ml contra a meta: tocar "+250 ml" soma; "−" tira um copo.
// Sem meta, mostra só os copos bebidos (nada inventado).
export function WaterCard({ waterMl = 0, unknown = false, goalMl, onAdd, onRemove, compact = false, className }) {
  const drunk = Math.floor(waterMl / GLASS_ML)
  const goalGlasses = goalMl > 0 ? Math.ceil(goalMl / GLASS_ML) : 0
  const glasses = unknown ? 0 : Math.min(MAX_GLASSES, Math.max(goalGlasses, drunk))
  const extra = Math.max(0, drunk - glasses)
  const label = unknown ? 'Total de água indisponível' : goalMl > 0 ? `${formatMl(waterMl)} de ${formatMl(goalMl)} ml de água` : `${formatMl(waterMl)} ml de água`

  return (
    <section aria-label="Água" className={cn('jf-surface rounded-3xl p-5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Água</h2>
        <p className="text-[14px] text-muted-foreground" aria-live="polite">
          <span className="sr-only">{label}</span>
          <span aria-hidden="true">
            {unknown ? 'Total indisponível' : <span className="jf-num text-[1.375rem] text-foreground">{formatMl(waterMl)}</span>}
            {!unknown && (goalMl > 0 ? ` / ${formatMl(goalMl)} ml` : ' ml')}
          </span>
        </p>
      </div>
      {glasses > 0 && !compact && (
        <div className="mt-3 flex flex-wrap items-end gap-1.5" aria-hidden="true">
          {Array.from({ length: glasses }, (_, index) => (
            <Glass key={index} full={index < drunk} />
          ))}
          {extra > 0 && <span className="jf-num ml-1 text-[15px] text-muted-foreground">+{extra}</span>}
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <Button variant="secondary" size="icon" className="size-12 shrink-0" aria-label="Tirar um copo de 250 ml" onClick={onRemove} disabled={!onRemove || waterMl <= 0}>
          <Minus />
        </Button>
        <Button className="h-12 flex-1" onClick={onAdd} disabled={!onAdd}>
          <Plus />
          250 ml
        </Button>
      </div>
    </section>
  )
}
