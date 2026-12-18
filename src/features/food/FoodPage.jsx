import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { BookOpen, CopyPlus, NotebookPen, Plus } from 'lucide-react'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { NutritionTabs } from '@/components/NutritionTabs'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { bySlot, copyItems, emptyDay, isSlot, itemsOf, previousDay, slotForHour, stripStart } from '@/lib/food/day'
import { getFoodDay } from '@/lib/food/store'
import { goalOf, sumTotals } from '@/lib/food/totals'
import { formatLongDate, isDateKey } from '@/lib/training/dates'
import { plural } from '@/lib/utils'
import { useDayActions, useMealActions } from './actions'
import { DayStrip } from './DayStrip'
import { Flash } from './FoodRow'
import { DaySummary } from './DaySummary'
import { MealCard } from './MealCard'
import { SaveMealSheet } from './MealSheets'
import { PortionSheet } from './PortionSheet'
import { foodKeys, useFoodDay, useFoodRange, useNutritionProfile } from './queries'
import { DISCLAIMER, foodErrorMessage, useFlash, useToday } from './shared'
import { todayFoodReadState } from './today-food-state'
import { WaterCard } from './WaterCard'
import { FotoRefeicaoEntry } from '@/features/foto/FotoRefeicaoEntry'

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

// Ação rápida: ícone em cima, rótulo de até 2 linhas embaixo (3 por linha a 390 px).
const QUICK = 'h-auto min-h-[4.5rem] flex-col gap-1.5 whitespace-normal px-2 py-3 text-center text-[13px] leading-tight [&_svg]:size-5'

// "Copiar ontem": copia direto se o dia está vazio; com itens, pede confirmação no lugar (sem modal).
function useCopyYesterday({ uid, date, day, onCopy }) {
  const queryClient = useQueryClient()
  // { date, items }: a confirmação vale só para o dia em que foi pedida (trocar de dia a descarta).
  const [pendingCopy, setPendingCopy] = useState(null)
  const confirm = pendingCopy?.date === date ? pendingCopy.items : null
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)

  async function run(task) {
    setError(null)
    setPending(true)
    try {
      await task()
    } catch (err) {
      setError(foodErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  return {
    confirm,
    pending,
    error,
    start: () =>
      run(async () => {
        const yesterday = previousDay(date)
        const source = await queryClient.fetchQuery({ queryKey: foodKeys.day(uid, yesterday), queryFn: () => getFoodDay(uid, yesterday), staleTime: 60_000 })
        const items = itemsOf(source ?? emptyDay(yesterday))
        if (!items.length) setError('O dia anterior não tem nada registrado.')
        // Com itens, ou sem saber o que o dia já tem (sem internet e sem cópia), pergunta antes de somar.
        else if (day.items.length || day.unknown) setPendingCopy({ date, items })
        else await onCopy(items)
      }),
    copy: () => {
      const items = confirm
      setPendingCopy(null)
      return items ? run(() => onCopy(items)) : Promise.resolve()
    },
    cancel: () => setPendingCopy(null),
  }
}

function CopyConfirm({ copier, count, unknown }) {
  if (!copier.confirm) return null
  const copying = plural(copier.confirm.length, 'item', 'itens')
  return (
    <div role="group" aria-label="Confirmar cópia" className="jf-toast mt-3 rounded-2xl bg-secondary/60 p-4 shadow-[inset_0_0_0_1px_hsl(var(--border))]">
      <p className="text-[15px]">
        {unknown && !count
          ? `Sem internet, não dá para ver o que este dia já tem. Somar ${copying} do dia anterior mesmo assim?`
          : `Este dia já tem ${plural(count, 'item', 'itens')}. Somar ${copying} do dia anterior?`}
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={copier.cancel}>
          Cancelar
        </Button>
        <Button size="sm" onClick={copier.copy}>
          Copiar
        </Button>
      </div>
    </div>
  )
}

function useFoodDate() {
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const requested = params.get('date')
  const date = isDateKey(requested) && requested <= today ? requested : today
  return { today, date, setParams }
}

export function OpeningQueries({ uid }) {
  const { date } = useFoodDate()
  useFoodDay(uid, date)
  return null
}

// /comida — faixa de dias, resumo com anéis, água, ações rápidas e as refeições do dia.
export function FoodPage() {
  const { user } = useAuth()
  const uid = user.uid
  const { today, date, setParams } = useFoodDate()
  const range = useFoodRange(uid, stripStart(today), today)
  const dayQuery = useFoodDay(uid, date)
  const profile = useNutritionProfile(uid)
  const actions = useDayActions(uid, date)
  const meals = useMealActions(uid)
  const [editing, setEditing] = useState(null)
  const [editingBusy, setEditingBusy] = useState(false)
  const [saving, setSaving] = useState(null)
  const [flash, setFlash] = useFlash()
  const [error, setError] = useState(null)

  // Sem rede e sem cópia deste dia no aparelho (ex.: primeiro acesso do dia já na academia): mostra o
  // dia vazio e deixa lançar; o lançamento soma no servidor (arrayUnion), sem apagar o que já está lá.
  const day = dayQuery.data ?? emptyDay(date)
  const dayState = todayFoodReadState(dayQuery)
  const unknownOffline = dayState === 'unavailable'
  const goalState = todayFoodReadState(profile)
  const items = itemsOf(day)
  const slots = bySlot(items)
  const totals = sumTotals(items)
  // Hoje: a meta vigente. Dia passado: a que valia quando foi registrado.
  const goal = date === today ? goalOf(profile.data) : (day.goalSnapshot ?? goalOf(profile.data))
  const slotNow = slotForHour(new Date().getHours())
  const copier = useCopyYesterday({
    uid,
    date,
    day: unknownOffline ? { ...day, unknown: true } : day,
    onCopy: async (source) => {
      const copied = copyItems(source)
      await actions.add(copied)
      setFlash(`${plural(copied.length, 'item copiado', 'itens copiados')} do dia anterior.`)
    },
  })

  function select(next) {
    setParams(next === today ? {} : { date: next }, { replace: true })
    setError(null)
  }

  function run(task) {
    setError(null)
    task.catch((err) => setError(foodErrorMessage(err)))
  }

  async function changeEditing(write) {
    setEditingBusy(true)
    setError(null)
    try {
      await write()
      setEditing(null)
    } catch (err) {
      setError(foodErrorMessage(err))
    } finally {
      setEditingBusy(false)
    }
  }

  let body
  if (dayQuery.isPending && !unknownOffline) body = <div className="jf-surface mt-4 flex min-h-48 items-center rounded-3xl px-5"><LoadingLine>Abrindo o dia</LoadingLine></div>
  else if (dayQuery.isError && dayState !== 'cached') body = <ErrorBlock message={errorMessage(dayQuery.error)} onRetry={() => dayQuery.refetch()} />
  else {
    body = (
      <>
        {dayState === 'cached' && (
          <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary/60 px-4 py-2 text-sm text-secondary-foreground">
            <span>Não consegui atualizar o dia. Exibindo os dados guardados neste aparelho.</span>
            <Button variant="ghost" size="sm" onClick={() => dayQuery.refetch()}>Tentar de novo</Button>
          </div>
        )}
        {unknownOffline && (
          <p role="status" className="mt-4 rounded-2xl bg-secondary/60 px-4 py-3 text-[14px] text-secondary-foreground">
            Sem internet e sem cópia deste dia no aparelho. O que você lançar agora fica guardado e sobe quando a internet voltar.
          </p>
        )}
        {unknownOffline ? (
          <p className="jf-surface mt-4 rounded-3xl p-5 text-muted-foreground">Totais do dia indisponíveis</p>
        ) : (
          <DaySummary className="mt-4" totals={totals} goal={goal} goalUnknown={!goal && (goalState === 'unavailable' || goalState === 'loading')} goalHref="/comida/metas" />
        )}
        <Button asChild size="lg" className="mt-4 w-full">
          <Link to={`/comida/adicionar?slot=${slotNow}&date=${date}`}>
            <Plus />
            Registrar alimento
          </Link>
        </Button>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Button variant="secondary" className={QUICK} onClick={copier.start} disabled={copier.pending || Boolean(copier.confirm)}>
            <CopyPlus />
            Copiar ontem
          </Button>
          <Button asChild variant="secondary" className={QUICK}>
            <Link to={`/comida/adicionar?slot=${slotNow}&date=${date}&tab=refeicoes`}>
              <BookOpen />
              Refeição salva
            </Link>
          </Button>
          <Button asChild variant="secondary" className={QUICK}>
            <Link to={`/comida/escrever?slot=${slotNow}&date=${date}`}>
              <NotebookPen />
              Escrever o que comi
            </Link>
          </Button>
        </div>
        <CopyConfirm copier={copier} count={day.items.length} unknown={unknownOffline} />
        <div className="mt-2 px-1">
          {error || copier.error ? <ErrorLine>{error || copier.error}</ErrorLine> : <Flash>{flash}</Flash>}
        </div>

        <section aria-labelledby="refeicoes-titulo" className="mt-4 space-y-3">
          <h2 id="refeicoes-titulo" className="jf-display mb-4 text-[1.75rem]">Refeições do dia</h2>
          <div className="jf-surface divide-y divide-border overflow-hidden rounded-3xl">
            {slots.map((slot) => (
              <MealCard
                key={slot.id}
                slot={slot}
                addHref={`/comida/adicionar?slot=${slot.id}&date=${date}`}
                onItem={(item) => {
                  setError(null)
                  setEditing(item)
                }}
                onSaveMeal={() => setSaving(slot)}
              />
            ))}
          </div>
        </section>
        <WaterCard
          className="mt-6"
          waterMl={day.waterMl}
          unknown={unknownOffline}
          goalMl={goal?.waterMl}
          onAdd={() => run(actions.water(250))}
          onRemove={() => run(actions.water(-250))}
        />
      </>
    )
  }

  return (
    <>
      <header className="mb-4 mt-4">
        <h1 className="jf-display text-[2.75rem] sm:text-5xl">Nutrição</h1>
        <p className="mt-2 text-muted-foreground">
          {date === today ? 'Hoje, ' : ''}
          {date === today ? formatLongDate(date) : capitalize(formatLongDate(date))}
        </p>
        <NutritionTabs className="mt-4" />
      </header>

      <DayStrip today={today} selected={date} marked={range.data?.days ?? {}} onSelect={select} />
      <FotoRefeicaoEntry uid={uid} date={date} />
      {body}

      <p className="mt-8 text-center text-[13px] text-muted-foreground">{DISCLAIMER}</p>

      <PortionSheet
        target={editing && { food: { id: editing.foodId, name: editing.name, brand: editing.brand, per: editing.per }, qty: editing.qty, slot: editing.slot, mode: 'edit' }}
        busy={editingBusy}
        onClose={() => !editingBusy && setEditing(null)}
        onSubmit={({ quantity, slot }) => changeEditing(() => actions.update(editing, { quantity, slot: isSlot(slot) ? slot : undefined }))}
        onRemove={() => changeEditing(async () => {
          await actions.remove(editing)
          setFlash(`${editing.name} removido.`)
        })}
        error={editing ? error : null}
      />
      <SaveMealSheet
        key={saving?.id ?? 'fechado'}
        slot={saving}
        onClose={() => setSaving(null)}
        onSave={async (meal) => {
          await meals.create(meal)
          setSaving(null)
          setFlash(`Refeição salva: ${meal.name}.`)
        }}
      />
    </>
  )
}
