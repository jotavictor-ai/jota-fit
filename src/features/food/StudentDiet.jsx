import { Link } from 'react-router'
import { Target } from 'lucide-react'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { emptyDay, itemsOf } from '@/lib/food/day'
import { formatGrams, formatKcal, formatMl } from '@/lib/food/format'
import { setByLabel } from '@/lib/food/targets'
import { goalOf, sumTotals } from '@/lib/food/totals'
import { plural } from '@/lib/utils'
import { DaySummaryCompact } from './DaySummary'
import { useFoodDay, useNutritionProfile } from './queries'
import { useToday } from './shared'

// Painel do personal: a meta do aluno e o consumo de hoje (lê foodDays/{hoje} e nutrition/profile).
export function StudentDiet({ alunoId, first, active }) {
  const { user } = useAuth()
  const today = useToday()
  const day = useFoodDay(alunoId, today, { enabled: active })
  const profile = useNutritionProfile(alunoId, { enabled: active })

  let body
  if (!active) {
    body = <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">Com o acompanhamento pausado, a dieta fica fechada para você. Retome para ver.</p>
  } else if (day.isPending || profile.isPending) body = <LoadingLine>Carregando a dieta</LoadingLine>
  else if (day.isError || profile.isError) {
    const failed = day.isError ? day : profile
    body = <ErrorBlock message={errorMessage(failed.error)} onRetry={() => failed.refetch()} />
  } else {
    const current = day.data ?? emptyDay(today)
    const items = itemsOf(current)
    const goal = goalOf(profile.data)
    const totals = sumTotals(items)
    body = (
      <div className="jf-surface rounded-3xl p-5">
        <p className="mb-3 text-[13px] text-muted-foreground">
          Hoje · {items.length ? plural(items.length, 'item lançado', 'itens lançados') : `${first} ainda não lançou nada`}
        </p>
        <DaySummaryCompact totals={totals} goal={goal} />
        <dl className="mt-4 divide-y divide-border/70 border-t border-border/70">
          <div className="flex min-h-12 items-center justify-between gap-3 py-2">
            <dt className="text-sm text-muted-foreground">Água</dt>
            <dd className="text-[15px]">
              <span className="jf-num text-[17px]">{formatMl(current.waterMl)}</span>
              {goal?.waterMl ? ` / ${formatMl(goal.waterMl)}` : ''} ml
            </dd>
          </div>
          <div className="flex min-h-12 items-center justify-between gap-3 py-2">
            <dt className="text-sm text-muted-foreground">Meta</dt>
            <dd className="min-w-0 text-right text-[15px]">
              {goal ? (
                <>
                  <span className="jf-num text-[17px]">{formatKcal(goal.kcal)}</span> kcal · P {formatGrams(goal.proteinG)} · C {formatGrams(goal.carbsG)} · G {formatGrams(goal.fatG)} g
                </>
              ) : (
                <span className="text-muted-foreground">Sem meta</span>
              )}
            </dd>
          </div>
        </dl>
        {profile.data && <p className="mt-1 text-[13px] text-muted-foreground">{setByLabel(profile.data, user.uid)}</p>}
        <Button asChild variant={goal ? 'secondary' : 'default'} className="mt-4 w-full">
          <Link to={`/comida/metas?aluno=${alunoId}`}>
            <Target />
            {goal ? 'Ajustar meta' : 'Definir meta'}
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <section aria-labelledby="dieta-heading" className="mt-10">
      <h2 id="dieta-heading" className="jf-display mb-4 text-[1.75rem]">
        Dieta
      </h2>
      {body}
    </section>
  )
}
