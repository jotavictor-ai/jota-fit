import { useId, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ListChecks, Search, X } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { buildItem, isSlot, slotForHour, slotIn } from '@/lib/food/day'
import { formatKcal } from '@/lib/food/format'
import { parseNutritionText } from '@/lib/food/parse'
import { formatPortion, scaleFood } from '@/lib/food/quantity'
import { sumTotals } from '@/lib/food/totals'
import { isDateKey, relativeDay } from '@/lib/training/dates'
import { plural } from '@/lib/utils'
import { useDayActions } from './actions'
import { PortionSheet, SlotChips } from './PortionSheet'
import { useFoodDay, useFoodLibrary } from './queries'
import { DISCLAIMER, briefly, foodErrorMessage, useToday } from './shared'

const EXAMPLE = '2 ovos e 100g de arroz no café'

function preview(candidate) {
  try {
    return scaleFood(candidate.food, candidate.quantity)
  } catch {
    return null
  }
}

// /comida/escrever — texto livre ("2 ovos e 100g de arroz no café"), interpretado no aparelho (sem rede),
// revisão com troca do alimento e da quantidade, e um toque lança tudo.
export function WriteFoodPage() {
  const { user } = useAuth()
  const uid = user.uid
  const navigate = useNavigate()
  const formId = useId()
  const today = useToday()
  const [params] = useSearchParams()
  const date = isDateKey(params.get('date')) && params.get('date') <= today ? params.get('date') : today
  const fallbackSlot = isSlot(params.get('slot')) ? params.get('slot') : slotForHour(new Date().getHours())
  const library = useFoodLibrary(uid)
  // O dia carregado: o lançamento parte dele (nunca de um dia vazio inventado) e o limite é conferido.
  useFoodDay(uid, date)
  const actions = useDayActions(uid, date)
  const [text, setText] = useState('')
  const [result, setResult] = useState(null)
  const [slot, setSlot] = useState(fallbackSlot)
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)
  const backHref = date === today ? '/comida' : `/comida?date=${date}`

  function interpret(event) {
    event.preventDefault()
    setError(null)
    if (!text.trim()) {
      setError(`Escreva o que comeu. Ex.: ${EXAMPLE}`)
      return
    }
    const parsed = parseNutritionText(text, { index: library.data.index, slot: fallbackSlot })
    setResult(parsed)
    setSlot(parsed.slot)
    if (!parsed.candidates.length && !parsed.unmatched.length) setError('Não achei alimento nesse texto. Tente com a quantidade e o nome, como no exemplo.')
  }

  function update(id, patch) {
    setResult((prev) => ({ ...prev, candidates: prev.candidates.map((candidate) => (candidate.id === id ? { ...candidate, ...patch } : candidate)) }))
  }

  function remove(id) {
    setResult((prev) => ({ ...prev, candidates: prev.candidates.filter((candidate) => candidate.id !== id) }))
  }

  // Trocar o alimento sugerido: a opção vira a principal e a antiga vai para as opções.
  function swap(candidate, option) {
    const alternatives = [candidate.food, ...candidate.alternatives.filter((item) => item !== option)]
    const quantity = candidate.quantity.grams != null && !(option.servingGrams > 0) ? { servings: 1 } : candidate.quantity
    update(candidate.id, { food: option, alternatives, quantity })
    setEditing((prev) => prev && { ...prev, food: option, alternatives, qty: quantity })
  }

  const candidates = result?.candidates ?? []
  const items = candidates.map(preview).filter(Boolean)
  const totals = sumTotals(items)

  // Lança e volta para a Comida. Erro que chega logo (limite do dia, sem permissão) fica nesta tela;
  // sem internet, a gravação segue na fila e a Comida já mostra os itens.
  async function launch() {
    setPending(true)
    setError(null)
    try {
      const now = Date.now()
      const list = candidates.map((candidate, index) => buildItem(candidate.food, candidate.quantity, { slot, source: 'texto', now: now + index }))
      const saving = actions.add(list)
      saving.catch(() => {})
      await briefly(saving)
      navigate(backHref)
    } catch (err) {
      setError(foodErrorMessage(err))
      setPending(false)
    }
  }

  let body
  if (library.isPending) body = <LoadingLine>Abrindo os alimentos</LoadingLine>
  else if (library.isError) body = <ErrorBlock message={errorMessage(library.error)} onRetry={() => library.refetch()} />
  else {
    body = (
      <>
        <form id={formId} onSubmit={interpret} noValidate>
          <label htmlFor={`${formId}-texto`} className="sr-only">
            O que você comeu
          </label>
          <textarea
            id={`${formId}-texto`}
            rows={3}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={EXAMPLE}
            autoCapitalize="sentences"
            className="w-full resize-y rounded-2xl bg-card px-4 py-3.5 text-[17px] leading-relaxed text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input))] placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary))] focus-visible:outline-none"
          />
          <Button type="submit" variant={result ? 'secondary' : 'default'} className="mt-3 w-full">
            <ListChecks />
            {result ? 'Interpretar de novo' : 'Interpretar'}
          </Button>
        </form>
        <div className="mt-3">
          <ErrorLine>{error}</ErrorLine>
        </div>

        {result && (
          <section aria-labelledby="revisao" className="mt-6">
            <h2 id="revisao" className="jf-display mb-3 text-[1.75rem]">
              Confira
            </h2>
            <SlotChips value={slot} onChange={setSlot} label={result.slotFound ? 'Refeição (achei no texto)' : 'Refeição'} />
            {candidates.length > 0 && (
              <ul aria-label="Alimentos encontrados" className="jf-surface mt-4 divide-y divide-border/70 overflow-hidden rounded-3xl">
                {candidates.map((candidate) => {
                  const scaled = preview(candidate)
                  return (
                    <li key={candidate.id} className="flex items-center gap-1 pr-1">
                      <button
                        type="button"
                        onClick={() => setEditing({ id: candidate.id, food: candidate.food, qty: candidate.quantity, alternatives: candidate.alternatives, mode: 'review', slot })}
                        className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{candidate.food.name}</span>
                          <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                            {scaled ? formatPortion(scaled) : '—'} · “{candidate.phrase}”
                          </span>
                        </span>
                        <span className="jf-num shrink-0 text-[17px]">{scaled ? formatKcal(scaled.kcal) : '—'}</span>
                      </button>
                      <Button variant="ghost" size="icon" className="shrink-0" aria-label={`Tirar ${candidate.food.name}`} onClick={() => remove(candidate.id)}>
                        <X />
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
            {result.unmatched.length > 0 && (
              <div className="jf-surface mt-4 rounded-3xl p-5">
                <p className="text-[15px] font-semibold">Não reconheci</p>
                <ul className="mt-2 space-y-1">
                  {result.unmatched.map((phrase) => (
                    <li key={phrase} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-muted-foreground">“{phrase}”</span>
                      <Button asChild variant="ghost" size="sm" className="-mr-2 shrink-0">
                        <Link to={`/comida/adicionar?slot=${slot}&date=${date}`}>
                          <Search />
                          Buscar
                        </Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-4 text-[13px] text-muted-foreground">Toque num alimento para mudar a quantidade ou trocar por outro. {DISCLAIMER}</p>
          </section>
        )}
      </>
    )
  }

  return (
    <>
      <BackLink to={backHref}>Nutrição</BackLink>
      <header className="mb-4 mt-3">
        <h1 className="jf-display text-[2.5rem] leading-[0.95]">Escrever o que comi</h1>
        <p className="mt-1.5 text-muted-foreground">
          {relativeDay(date, today) === 'hoje' ? 'Hoje' : relativeDay(date, today)} · do jeito que você fala, com quantidade e refeição
        </p>
      </header>
      {body}

      {candidates.length > 0 && (
        <CtaBar>
          <Button size="lg" className="h-14 w-full rounded-2xl text-base" onClick={launch} disabled={pending}>
            Lançar {plural(candidates.length, 'item', 'itens')} {slotIn(slot)} · {formatKcal(totals.kcal)} kcal
          </Button>
        </CtaBar>
      )}

      <PortionSheet
        target={editing}
        onClose={() => setEditing(null)}
        onSubmit={({ quantity }) => {
          update(editing.id, { quantity })
          setEditing(null)
        }}
        onSwap={(option) => {
          const candidate = candidates.find((item) => item.id === editing.id)
          if (candidate) swap(candidate, option)
        }}
      />
    </>
  )
}
