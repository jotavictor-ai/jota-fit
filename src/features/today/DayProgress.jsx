import { Link } from 'react-router'
import { Check, Dumbbell, Pill, Utensils } from 'lucide-react'
import { useFoodDay } from '@/features/food/queries'
import { useToday } from '@/features/food/shared'
import { todayFoodReadState } from '@/features/food/today-food-state'
import { useSupplementDay, useSupplements } from '@/features/supplements/queries'
import { useActiveSession, useTrainingStats } from '@/features/training/queries'
import { bySlot, itemsOf } from '@/lib/food/day'
import { workoutPath } from '@/lib/program/alternates'
import { dayPlan } from '@/lib/supplements/model'
import { trainedOn } from '@/lib/training/stats'
import { cn } from '@/lib/utils'

function Entry({ icon: Icon, label, value, marked, to }) {
  return (
    <Link to={to} className="min-w-0 rounded-xl px-2 py-1.5 focus-visible:-outline-offset-2 hover:bg-secondary/50 sm:px-4">
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        {label}
      </span>
      <span className={cn('jf-num mt-2 flex min-h-7 items-center gap-1 text-xl leading-tight', marked && 'text-primary')}>
        {marked && <Check aria-hidden="true" className="size-4 shrink-0" />}
        {value}
      </span>
    </Link>
  )
}

function waiting(query) {
  return query.isError || query.fetchStatus === 'paused' ? 'Indisponível' : 'Carregando'
}

function TrainingEntry({ uid, today }) {
  const stats = useTrainingStats(uid)
  const active = useActiveSession(uid)
  const last = stats.data?.lastSession
  const trained = last?.date === today || trainedOn(stats.data?.calendar, today)
  let value = 'Sem registro'
  let to = '/treino'

  if (active.data) {
    value = 'Em treino'
    to = workoutPath('sessao', active.data)
  } else if (trained) {
    value = 'Feito'
    if (last?.date === today && last.id) to = `/treino/resumo/${last.id}`
  } else if (!active.isSuccess || !stats.isSuccess) {
    value = waiting(active.isSuccess ? stats : active)
  }

  return <Entry icon={Dumbbell} label="Treino" value={value} marked={trained && !active.data} to={to} />
}

function MealEntry({ uid, today }) {
  const day = useFoodDay(uid, today)
  const state = todayFoodReadState(day)
  const known = state === 'ready' || state === 'cached'
  const meals = bySlot(itemsOf(day.data)).filter((slot) => slot.items.length).length
  const value = known ? meals : state === 'loading' ? 'Carregando' : 'Indisponível'

  return <Entry icon={Utensils} label="Refeições" value={value} marked={known && meals > 0} to="/comida" />
}

function SupplementEntry({ uid, today }) {
  const items = useSupplements(uid)
  const hasActive = items.data?.some((item) => item.active)
  const marks = useSupplementDay(uid, today, { enabled: Boolean(hasActive) })
  let value = waiting(items.isSuccess ? marks : items)
  let complete = false

  if (marks.data?.unknown && hasActive) {
    value = 'Indisponível'
  } else if (items.isSuccess && (!hasActive || marks.isSuccess)) {
    const plan = dayPlan(items.data, marks.data, today)
    value = plan.due ? `${plan.done} de ${plan.due}` : 'Sem previsão'
    complete = plan.due > 0 && plan.done === plan.due
  }

  return <Entry icon={Pill} label="Suplementos" value={value} marked={complete} to="/suplementos" />
}

export function DayProgress({ uid }) {
  const today = useToday()
  return (
    <nav aria-label="Registros de hoje" className="jf-surface mb-8 grid grid-cols-3 divide-x divide-border/70 rounded-3xl px-2 py-3">
      <TrainingEntry uid={uid} today={today} />
      <MealEntry uid={uid} today={today} />
      <SupplementEntry uid={uid} today={today} />
    </nav>
  )
}
