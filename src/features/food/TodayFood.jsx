import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronRight, Plus, Scale } from 'lucide-react'
import { ErrorLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { emptyDay, itemsOf } from '@/lib/food/day'
import { formatMl } from '@/lib/food/format'
import { goalOf, sumTotals } from '@/lib/food/totals'
import { formatKgValue, formatRate } from '@/lib/food/weight'
import { shortDay } from '@/lib/training/dates'
import { useDayActions, useWeightActions } from './actions'
import { DaySummaryCompact } from './DaySummary'
import { useBodyStats, useFoodDay, useNutritionProfile } from './queries'
import { foodErrorMessage, useToday } from './shared'
import { WeightSheet } from './WeightSheet'

// Hoje: dieta do dia (anel de kcal + P/C/G, abre a Comida), água com +250 ml e peso com 1 toque.
export function TodayFood() {
  const { user } = useAuth()
  const uid = user.uid
  const today = useToday()
  const day = useFoodDay(uid, today)
  const profile = useNutritionProfile(uid)
  const body = useBodyStats(uid)
  const actions = useDayActions(uid, today)
  const weights = useWeightActions(uid)
  const [weighing, setWeighing] = useState(false)
  const [error, setError] = useState(null)

  const current = day.data ?? emptyDay(today)
  const totals = sumTotals(itemsOf(current))
  const goal = goalOf(profile.data)
  const last = body.data?.last ?? null
  const rate = formatRate(body.data?.weeklyRateKg)

  return (
    <section aria-labelledby="hoje-alimentacao" className="mb-8">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="hoje-alimentacao" className="jf-display text-[1.75rem]">
          Alimentação
        </h2>
        <Link to="/comida" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Ver o dia
        </Link>
      </div>

      <Link to="/comida" aria-label="Dieta de hoje: abrir a Comida" className="jf-surface jf-press block rounded-3xl p-5 hover:bg-card-raised">
        <DaySummaryCompact totals={totals} goal={goal} />
        <p className="mt-3 flex items-center justify-between gap-2 border-t border-border/70 pt-3 text-[14px] text-muted-foreground">
          {goal ? `Meta de ${new Intl.NumberFormat('pt-BR').format(goal.kcal)} kcal` : profile.isError ? 'Meta indisponível sem internet' : 'Sem meta definida'}
          <span className="inline-flex items-center gap-1 font-semibold text-foreground">
            Lançar comida
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </span>
        </p>
      </Link>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="jf-surface flex flex-col rounded-3xl p-4">
          <p className="text-[14px] font-semibold">Água</p>
          <p className="mt-2 text-[13px] text-muted-foreground" aria-live="polite">
            <span className="jf-num text-[1.75rem] leading-none text-foreground">{formatMl(current.waterMl)}</span>
            {goal?.waterMl ? ` / ${formatMl(goal.waterMl)}` : ''} ml
          </p>
          <Button
            className="mt-3 h-12 w-full"
            aria-label="Somar um copo de 250 ml"
            onClick={() => {
              setError(null)
              actions.water(250).catch((err) => setError(foodErrorMessage(err)))
            }}
          >
            <Plus />
            250 ml
          </Button>
        </div>

        <div className="jf-surface flex flex-col rounded-3xl p-4">
          <Link to="/peso" className="-m-1 rounded-xl p-1" aria-label={last ? `Peso: ${formatKgValue(last.weightKg)} kg, ver evolução` : 'Peso: ver evolução'}>
            <span className="flex items-center justify-between text-[14px] font-semibold">
              Peso
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </span>
            <span className="mt-2 block text-[13px] text-muted-foreground">
              {last ? (
                <>
                  <span className="jf-num text-[1.75rem] leading-none text-foreground">{formatKgValue(last.weightKg)}</span> kg
                </>
              ) : (
                <span className="text-[15px]">Sem registro</span>
              )}
            </span>
            <span className="mt-1 block truncate text-[12px] text-muted-foreground">{last ? (rate ?? shortDay(last.date, today)) : 'Registre para ver o ritmo'}</span>
          </Link>
          <Button variant="secondary" className="mt-auto h-12 w-full" onClick={() => setWeighing(true)}>
            <Scale />
            Registrar
          </Button>
        </div>
      </div>
      {error && (
        <div className="mt-2">
          <ErrorLine>{error}</ErrorLine>
        </div>
      )}

      <WeightSheet
        open={weighing}
        lastKg={last?.weightKg}
        today={today}
        onClose={() => setWeighing(false)}
        onSave={async (entry) => {
          await weights.register(entry)
          setWeighing(false)
        }}
      />
    </section>
  )
}
