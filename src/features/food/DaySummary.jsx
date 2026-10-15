import { Link } from 'react-router'
import { Target } from 'lucide-react'
import { ProgressRing } from '@/components/ProgressRing'
import { formatGrams, formatKcal } from '@/lib/food/format'
import { progress } from '@/lib/food/totals'
import { cn } from '@/lib/utils'

const MACROS = [
  { key: 'proteinG', label: 'Proteína' },
  { key: 'carbsG', label: 'Carbo' },
  { key: 'fatG', label: 'Gordura' },
]

// Barra do macro: só com meta (anel e barra só com dado real). Preenchimento por scaleX, sem animar.
function MacroBar({ label, value, target }) {
  const state = progress(value, target)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] text-secondary-foreground">{label}</span>
        <span className="whitespace-nowrap text-[13px] text-muted-foreground">
          <span className="jf-num text-[17px] text-foreground">{formatGrams(value)}</span>
          {state.target ? ` / ${formatGrams(state.target)}` : ''} g
        </span>
      </div>
      {state.ratio != null && (
        <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
          <div className="h-full w-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${state.ratio})` }} />
        </div>
      )}
    </div>
  )
}

function KcalCenter({ kcal, size }) {
  const big = size === 'lg'
  return (
    <div className="flex flex-col items-center leading-none">
      <span className={cn('jf-num', big ? 'text-[2.5rem]' : 'text-[1.5rem]')}>{formatKcal(kcal.value)}</span>
      {kcal.target != null && <span className={cn('mt-1 text-muted-foreground', big ? 'text-[13px]' : 'text-[11px]')}>de {formatKcal(kcal.target)}</span>}
    </div>
  )
}

function leftText(kcal) {
  if (kcal.target == null) return null
  if (kcal.over > 0) return { value: formatKcal(kcal.over), label: 'kcal acima da meta' }
  return { value: formatKcal(kcal.left), label: 'kcal restantes' }
}

// Resumo do dia: anel grande de kcal (consumido / meta) e P, C, G contra a meta.
// `goalUnknown`: a meta existe ou não, mas não dá para saber agora (sem rede e sem cópia no aparelho).
export function DaySummary({ totals, goal, goalHref, goalUnknown = false, className }) {
  const kcal = progress(totals.kcal, goal?.kcal)
  const left = leftText(kcal)
  return (
    <section aria-label="Resumo do dia" className={cn('jf-surface rounded-3xl p-5', className)}>
      <div className="flex items-center gap-5">
        {kcal.ratio != null ? (
          <ProgressRing value={kcal.ratio} size={124} stroke={10} label={`${formatKcal(kcal.value)} de ${formatKcal(kcal.target)} kcal`}>
            <KcalCenter kcal={kcal} size="lg" />
          </ProgressRing>
        ) : (
          <div className="grid size-[124px] shrink-0 place-items-center rounded-full bg-secondary/60">
            <span className="flex flex-col items-center leading-none">
              <span className="jf-num text-[2.5rem]">{formatKcal(kcal.value)}</span>
              <span className="mt-1 text-[13px] text-muted-foreground">kcal</span>
            </span>
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-3">
          {MACROS.map((macro) => (
            <MacroBar key={macro.key} label={macro.label} value={totals[macro.key]} target={goal?.[macro.key]} />
          ))}
        </div>
      </div>
      <div className="mt-4 flex min-h-11 items-center justify-between gap-3 border-t border-border/70 pt-3">
        {left ? (
          <p className="text-[14px] text-muted-foreground">
            <span className="jf-num text-[19px] text-foreground">{left.value}</span> {left.label}
          </p>
        ) : (
          <p className="text-[14px] text-muted-foreground">{goalUnknown ? 'Meta indisponível sem internet' : 'Sem meta definida'}</p>
        )}
        {goalHref && !goalUnknown && (
          <Link to={goalHref} className="-mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-primary">
            <Target className="size-4" aria-hidden="true" />
            {goal ? 'Metas' : 'Definir meta'}
          </Link>
        )}
      </div>
    </section>
  )
}

// Versão compacta (Hoje e painel do personal): anel menor e P, C, G em números.
export function DaySummaryCompact({ totals, goal }) {
  const kcal = progress(totals.kcal, goal?.kcal)
  return (
    <div className="flex items-center gap-4">
      {kcal.ratio != null ? (
        <ProgressRing value={kcal.ratio} size={84} stroke={7} label={`${formatKcal(kcal.value)} de ${formatKcal(kcal.target)} kcal`}>
          <KcalCenter kcal={kcal} />
        </ProgressRing>
      ) : (
        <div className="grid size-[84px] shrink-0 place-items-center rounded-full bg-secondary/60">
          <span className="flex flex-col items-center leading-none">
            <span className="jf-num text-[1.5rem]">{formatKcal(kcal.value)}</span>
            <span className="mt-1 text-[11px] text-muted-foreground">kcal</span>
          </span>
        </div>
      )}
      <dl className="grid min-w-0 flex-1 grid-cols-3 gap-3">
        {MACROS.map((macro) => {
          const state = progress(totals[macro.key], goal?.[macro.key])
          return (
            <div key={macro.key} className="flex min-w-0 flex-col-reverse">
              <dt className="mt-1.5 truncate text-[12px] text-muted-foreground">{macro.label}</dt>
              <dd className="min-w-0">
                <span className="jf-num text-[1.375rem] leading-none">{formatGrams(totals[macro.key])}</span>
                <span className="ml-0.5 text-[12px] text-muted-foreground">g</span>
                {state.ratio != null && (
                  <span
                    role="img"
                    aria-label={`${formatGrams(state.value)} de ${formatGrams(state.target)} g`}
                    className="mt-1.5 block h-1 overflow-hidden rounded-full bg-secondary"
                  >
                    <span className="block h-full w-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${state.ratio})` }} />
                  </span>
                )}
              </dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}
