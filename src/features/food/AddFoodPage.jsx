import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronRight, NotebookPen, Plus, ScanBarcode, Search, X } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { PillTabs, TabPanel } from '@/components/PillTabs'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { buildItem, bySlot, emptyDay, isSlot, itemsOf, mealToItems, slotForHour, slotIn, slotLabel } from '@/lib/food/day'
import { formatKcal } from '@/lib/food/format'
import { barcodeFoodId } from '@/lib/food/off'
import { formatPortion, scaleFood } from '@/lib/food/quantity'
import { searchFoods } from '@/lib/food/search'
import { lookupBarcode } from '@/lib/food/service'
import { newFoodId } from '@/lib/food/store'
import { isDateKey, relativeDay } from '@/lib/training/dates'
import { plural } from '@/lib/utils'
import { useDayActions, useFoodActions, useMealActions } from './actions'
import { BarcodeSheet } from './BarcodeSheet'
import { FoodList, FoodRow } from './FoodRow'
import { MealSheet } from './MealSheets'
import { OwnFoodSheet } from './OwnFoodSheet'
import { PortionSheet } from './PortionSheet'
import { foodKeys, useFoodDay, useFoodLibrary, useMeals, useRecentFoods } from './queries'
import { foodErrorMessage, useFlash, useToday } from './shared'
import { todayFoodReadState } from './today-food-state'

const TABS = [
  { id: 'recentes', label: 'Recentes' },
  { id: 'favoritos', label: 'Favoritos' },
  { id: 'refeicoes', label: 'Refeições' },
  { id: 'meus', label: 'Meus alimentos' },
]

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

function Empty({ title, children }) {
  return (
    <div className="jf-surface rounded-3xl p-6">
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-[60ch] text-muted-foreground">{children}</p>}
    </div>
  )
}

function SearchBar({ value, onChange, onScan }) {
  const input = useRef(null)
  return (
    <div className="flex gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <label htmlFor="busca-alimento" className="sr-only">
          Buscar alimento
        </label>
        <input
          ref={input}
          id="busca-alimento"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Arroz, frango, ovo, pão..."
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-12 w-full rounded-2xl bg-card pl-12 pr-12 text-base text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input))] transition-shadow duration-150 ease-out placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary))] focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <button
            type="button"
            aria-label="Limpar busca"
            onClick={() => {
              onChange('')
              input.current?.focus()
            }}
            className="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-xl text-muted-foreground hover:text-foreground"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        )}
      </div>
      <Button variant="secondary" size="icon" className="size-12 shrink-0" aria-label="Ler código de barras" onClick={onScan}>
        <ScanBarcode />
      </Button>
    </div>
  )
}

function MealRow({ meal, onClick }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-[4.25rem] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{meal.name}</span>
          <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
            {plural(meal.items.length, 'alimento', 'alimentos')} · {meal.items.map((item) => item.name).join(', ')}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="jf-num text-[17px] leading-none">{formatKcal(meal.totals?.kcal)}</span>
          <span className="ml-1 text-[12px] text-muted-foreground">kcal</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  )
}

// /comida/adicionar?slot=&date= — busca (catálogo + seus alimentos), abas Recentes · Favoritos ·
// Refeições · Meus alimentos, código de barras e a folha de porção. Lançar um recente: 2 toques.
export function AddFoodPage() {
  const { user } = useAuth()
  const uid = user.uid
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const date = isDateKey(params.get('date')) && params.get('date') <= today ? params.get('date') : today
  const slot = isSlot(params.get('slot')) ? params.get('slot') : slotForHour(new Date().getHours())
  const tab = TABS.some((item) => item.id === params.get('tab')) ? params.get('tab') : 'recentes'
  const [query, setQuery] = useState('')
  const library = useFoodLibrary(uid)
  const recent = useRecentFoods(uid)
  const meals = useMeals(uid)
  const dayQuery = useFoodDay(uid, date)
  const actions = useDayActions(uid, date)
  const foodActions = useFoodActions(uid)
  const mealActions = useMealActions(uid)
  const [portion, setPortion] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [own, setOwn] = useState(null)
  const [meal, setMeal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [sheetError, setSheetError] = useState(null)
  const [flash, setFlash] = useFlash()

  const backHref = date === today ? '/comida' : `/comida?date=${date}`
  const results = useMemo(() => (library.data && query.trim() ? searchFoods(library.data.index, query) : null), [library.data, query])
  const ownFoods = (library.own.data ?? []).filter((food) => food.source !== 'catalogo')
  const favorites = (library.data?.items ?? []).filter((food) => food.favorite)
  const current = bySlot(itemsOf(dayQuery.data ?? emptyDay(date))).find((item) => item.id === slot)
  const dayState = todayFoodReadState(dayQuery)
  const list = results ? library.own : { recentes: recent, favoritos: library.own, refeicoes: meals, meus: library.own }[tab]
  let listFeedback = null
  if (list.isError) listFeedback = <ErrorBlock message={errorMessage(list.error)} onRetry={() => list.refetch()} />
  else if (list.isPending) listFeedback = <LoadingLine>Carregando a lista</LoadingLine>

  function setTab(next) {
    setParams((prev) => {
      const nextParams = new URLSearchParams(prev)
      nextParams.set('tab', next)
      return nextParams
    }, { replace: true })
  }

  // O favorito vem da biblioteca (o recente guarda só o snapshot do item).
  function openFood(food, qty) {
    setSheetError(null)
    const known = food.id ? library.data?.byId.get(food.id) : null
    setPortion({ food: { ...food, favorite: Boolean(known?.favorite ?? food.favorite) }, qty, slot, mode: 'add' })
  }

  async function addPortion({ quantity, slot: chosen }) {
    setBusy(true)
    setSheetError(null)
    try {
      const item = buildItem(portion.food, quantity, { slot: chosen, source: portion.food.source })
      await actions.add([item])
      setPortion(null)
      setQuery('')
      setFlash(`${item.name} ${slotIn(chosen)} · ${formatKcal(item.kcal)} kcal`)
    } catch (err) {
      setSheetError(foodErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function toggleFavorite() {
    setBusy(true)
    setSheetError(null)
    try {
      const next = await foodActions.toggleFavorite(portion.food)
      setPortion((prev) => prev && { ...prev, food: { ...prev.food, favorite: next.favorite } })
    } catch (err) {
      setSheetError(foodErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function lookup(code) {
    const result = await lookupBarcode(uid, code)
    setScanning(false)
    if (result.status === 'cached' || result.status === 'found') {
      if (result.status === 'found') queryClient.setQueryData(foodKeys.foods(uid), (old) => [result.food, ...(old ?? []).filter((item) => item.id !== result.food.id)])
      openFood(result.food)
      return
    }
    const notes = {
      incomplete: 'O Open Food Facts tem o produto, mas sem a tabela nutricional. Digite os valores do rótulo.',
      'not-found': 'Produto não encontrado no Open Food Facts. Cadastre com os valores do rótulo.',
      offline: 'Sem internet: digite os valores do rótulo.',
    }
    const draft = result.draft ? { ...result.draft, source: 'proprio' } : { barcode: result.code, servingLabel: '100 g' }
    setOwn({ food: draft, note: notes[result.status] })
  }

  async function saveOwn(food) {
    const existing = own.food?.id ? ownFoods.find((item) => item.id === own.food.id) : null
    const saved = existing ? await foodActions.update(existing, food) : await foodActions.create(food, food.barcode ? barcodeFoodId(food.barcode) : newFoodId(uid))
    setOwn(null)
    openFood(saved)
  }

  async function launchMeal(chosenMeal, chosen) {
    const items = mealToItems(chosenMeal, { slot: chosen })
    await actions.add(items)
    setMeal(null)
    setFlash(`${chosenMeal.name} ${slotIn(chosen)} · ${formatKcal(chosenMeal.totals?.kcal)} kcal`)
  }

  let body
  if (library.isPending) body = <LoadingLine>Abrindo os alimentos</LoadingLine>
  else if (library.isError) body = <ErrorBlock message={errorMessage(library.error)} onRetry={() => library.refetch()} />
  else if (results) {
    body = results.length ? (
      <FoodList label={`Resultados para ${query}`}>
        {results.map((food) => (
          <FoodRow key={`${food.source}-${food.id}`} food={food} onClick={() => openFood(food)} />
        ))}
      </FoodList>
    ) : (
      <>
        {listFeedback ?? <Empty title={`Nada com “${query.trim()}”`}>Tente outro nome. Se não existir, crie o seu ou leia o código de barras da embalagem.</Empty>}
        <div className="mt-4 grid gap-2">
          <Button variant="secondary" onClick={() => setOwn({ food: { name: query.trim(), servingLabel: '100 g' } })}>
            <Plus />
            Criar “{query.trim().slice(0, 30)}”
          </Button>
          <Button variant="ghost" onClick={() => setScanning(true)}>
            <ScanBarcode />
            Ler código de barras
          </Button>
        </div>
      </>
    )
  } else {
    let panel
    if (listFeedback) panel = listFeedback
    else if (tab === 'recentes') {
      if (!recent.data?.length) panel = <Empty title="Nada lançado ainda">Os alimentos que você lançar aparecem aqui, com a última quantidade. Comece pela busca.</Empty>
      else {
        panel = (
          <FoodList label="Recentes">
            {recent.data.map((entry) => {
              const scaled = (() => {
                try {
                  return scaleFood(entry.food, entry.qty)
                } catch {
                  return null
                }
              })()
              return (
                <FoodRow
                  key={entry.key}
                  food={entry.food}
                  detail={scaled ? formatPortion(scaled) : undefined}
                  kcal={scaled?.kcal}
                  onClick={() => openFood(entry.food, entry.qty)}
                />
              )
            })}
          </FoodList>
        )
      }
    } else if (tab === 'favoritos') {
      panel = favorites.length ? (
        <FoodList label="Favoritos">
          {favorites.map((food) => (
            <FoodRow key={`${food.source}-${food.id}`} food={food} onClick={() => openFood(food)} />
          ))}
        </FoodList>
      ) : (
        <Empty title="Nenhum favorito">Na folha do alimento, toque em Favoritar: ele passa a aparecer aqui.</Empty>
      )
    } else if (tab === 'refeicoes') {
      if (!meals.data?.length) panel = <Empty title="Nenhuma refeição salva">No card de uma refeição do dia, toque em “Salvar como refeição”. Depois ela entra aqui para lançar de uma vez.</Empty>
      else {
        panel = (
          <ul aria-label="Refeições salvas" className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
            {meals.data.map((item) => (
              <MealRow key={item.id} meal={item} onClick={() => setMeal(item)} />
            ))}
          </ul>
        )
      }
    } else {
      panel = ownFoods.length ? (
        <FoodList label="Meus alimentos">
          {ownFoods.map((food) => (
            <FoodRow key={food.id} food={food} onClick={() => openFood(food)} />
          ))}
        </FoodList>
      ) : (
        <Empty title="Nenhum alimento seu ainda">Crie o que não está no catálogo (a receita de casa, o lanche da padaria) ou leia o código de barras.</Empty>
      )
    }
    body = (
      <>
        <PillTabs tabs={TABS} value={tab} onChange={setTab} label="Listas de alimentos" idPrefix="comida" className="jf-scroll-x -mx-5 mb-4 px-5" />
        <TabPanel idPrefix="comida" id={tab}>
          {tab === 'meus' && (
            <Button variant="secondary" className="mb-3 w-full" onClick={() => setOwn({ food: null })}>
              <Plus />
              Criar alimento
            </Button>
          )}
          {panel}
        </TabPanel>
      </>
    )
  }

  const editable = portion && (portion.food.source === 'proprio' || portion.food.source === 'off') && ownFoods.find((item) => item.id === portion.food.id)

  return (
    <>
      <BackLink to={backHref}>Nutrição</BackLink>
      <header className="mb-4 mt-3">
        <h1 className="jf-display text-[2.5rem] leading-[0.95]">{slotLabel(slot)}</h1>
        <p className="mt-1.5 text-muted-foreground">{capitalize(relativeDay(date, today))} · busque, use os recentes ou leia o código</p>
      </header>

      <div className="sticky top-[calc(4rem+env(safe-area-inset-top,0px))] z-20 -mx-5 bg-background/95 px-5 pb-3 pt-2 backdrop-blur-md">
        <SearchBar value={query} onChange={setQuery} onScan={() => setScanning(true)} />
      </div>
      <div className="mt-2">{body}</div>

      <div className="mt-6 flex justify-center">
        <Button asChild variant="ghost">
          <Link to={`/comida/escrever?slot=${slot}&date=${date}`}>
            <NotebookPen />
            Escrever o que comi
          </Link>
        </Button>
      </div>

      <CtaBar>
        <div className="jf-surface-3 flex items-center gap-3 rounded-[1.375rem] py-2 pl-4 pr-2">
          <p role="status" aria-live="polite" className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-snug text-muted-foreground">
            {flash ? (
              <span className="text-foreground">{flash}</span>
            ) : (
              <>
                <span className="font-semibold text-foreground">{slotLabel(slot, { short: true })}</span>
                {dayState === 'loading' ? ' · carregando' : dayState === 'unavailable' ? ' · total indisponível' : current?.items.length ? (
                  <>
                    {' · '}
                    {plural(current.items.length, 'item', 'itens')} · <span className="jf-num text-[17px] text-foreground">{formatKcal(current.totals.kcal)}</span> kcal
                  </>
                ) : (
                  ' · nada ainda'
                )}
              </>
            )}
          </p>
          <Button className="shrink-0" onClick={() => navigate(backHref)}>
            <Check />
            Concluir
          </Button>
        </div>
      </CtaBar>

      <PortionSheet
        target={portion}
        onClose={() => !busy && setPortion(null)}
        onSubmit={addPortion}
        onFavorite={toggleFavorite}
        onEditFood={
          editable
            ? () => {
                setPortion(null)
                setOwn({ food: editable })
              }
            : undefined
        }
        busy={busy}
        error={sheetError}
      />
      <BarcodeSheet open={scanning} onClose={() => setScanning(false)} onLookup={lookup} />
      <OwnFoodSheet
        target={own}
        onClose={() => setOwn(null)}
        onSave={saveOwn}
        onDelete={
          own?.food?.id
            ? async () => {
                await foodActions.remove(own.food)
                setOwn(null)
              }
            : undefined
        }
      />
      <MealSheet
        key={meal?.id ?? 'fechada'}
        meal={meal}
        slot={slot}
        onClose={() => setMeal(null)}
        onLaunch={launchMeal}
        onSave={async (next) => {
          await mealActions.update(meal.id, next)
          setMeal(null)
          setFlash(`Refeição salva: ${next.name}`)
        }}
        onDelete={async () => {
          await mealActions.remove(meal.id)
          setMeal(null)
        }}
      />
    </>
  )
}
