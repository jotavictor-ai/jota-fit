import { useState } from 'react'
import { Check, Pill } from 'lucide-react'
import { Chip } from '@/components/Chip'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { ProgressRing } from '@/components/ProgressRing'
import { errorMessage } from '@/lib/errors'
import { dayPlan, isMedication } from '@/lib/supplements/model'
import { cn } from '@/lib/utils'
import { useSupplementActions } from './actions'
import { CheckMark, KindTag, UndoToast } from './parts'
import { useSupplementDay } from './queries'
import { formatTime, markNow, supplementErrorMessage, useUndo } from './shared'

function joinNames(names) {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`
}

// O que falta do dia, em uma linha: "Falta Magnésio", "Faltam Creatina e Magnésio", "Faltam 4".
function pendingText(plan) {
  const pending = plan.groups.flatMap((group) => group.entries).filter((entry) => !entry.taken)
  if (!pending.length) return 'Tudo tomado hoje'
  if (pending.length > 2) return `Faltam ${pending.length}`
  return `${pending.length === 1 ? 'Falta' : 'Faltam'} ${joinNames(pending.map((entry) => entry.item.name))}`
}

function Header({ plan }) {
  if (!plan.due) {
    return (
      <div className="px-5 pb-1 pt-5">
        <p className="font-semibold">Nada previsto para hoje</p>
        <p className="mt-0.5 text-[13px] text-muted-foreground">{plan.asNeeded.length ? 'Se precisar de algum, marque logo abaixo.' : 'Os seus itens são de outros dias da semana.'}</p>
      </div>
    )
  }
  const all = plan.done === plan.due
  // O anel mostra o progresso; o número fica no texto ao lado (sem repetir "1/3" dentro dele). A marcação
  // é anunciada pelo aviso de desfazer (role=status), não por aqui.
  const Icon = all ? Check : Pill
  return (
    <div className="flex items-center gap-4 px-5 pb-2 pt-5">
      <ProgressRing value={plan.done / plan.due} size={52} stroke={5}>
        <Icon className={cn('size-5', all ? 'text-primary' : 'text-muted-foreground')} strokeWidth={all ? 2.75 : 2} aria-hidden="true" />
      </ProgressRing>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          <span className="jf-num text-[1.375rem] leading-none">{plan.done}</span> de <span className="jf-num text-[1.375rem] leading-none">{plan.due}</span> tomados hoje
        </p>
        <p className={cn('mt-0.5 truncate text-[13px]', all ? 'text-primary' : 'text-muted-foreground')}>{pendingText(plan)}</p>
      </div>
    </div>
  )
}

// Linha de um item previsto: o toque na linha inteira marca e desmarca (o check grande fica à direita).
function Row({ entry, onToggle }) {
  const { item, taken, at } = entry
  const detail = [item.dose, taken && at ? `tomado às ${formatTime(at)}` : null].filter(Boolean).join(' · ')
  return (
    <li>
      <button
        type="button"
        aria-pressed={taken}
        onClick={() => onToggle(entry)}
        className="flex min-h-[4.25rem] w-full items-center gap-3 px-5 py-2.5 text-left transition-colors duration-150 ease-out focus-visible:-outline-offset-2 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-secondary/40"
      >
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold">{item.name}</span>
            {isMedication(item) && <KindTag kind={item.kind} />}
          </span>
          {detail && <span className={cn('mt-0.5 block truncate text-[13px]', taken ? 'text-secondary-foreground' : 'text-muted-foreground')}>{detail}</span>}
        </span>
        <CheckMark on={taken} />
      </button>
    </li>
  )
}

// O dia: anel "3 de 5", os previstos por momento (toque marca/desmarca, com desfazer) e os "quando precisar".
// `items`: a lista já carregada. Funciona sem internet: a marcação fica na fila do aparelho.
export function SupplementChecklist({ uid, items, date, className }) {
  const day = useSupplementDay(uid, date)
  const actions = useSupplementActions(uid)
  const undo = useUndo()
  const [error, setError] = useState(null)

  if (day.isPending) return <LoadingLine>Abrindo o dia</LoadingLine>
  if (day.isError) return <ErrorBlock message={errorMessage(day.error)} onRetry={() => day.refetch()} />

  const plan = dayPlan(items, day.data, date)
  const unknown = Boolean(day.data?.unknown)

  function save(item, entry) {
    setError(null)
    actions.mark(item, date, entry).catch((err) => setError(supplementErrorMessage(err)))
  }

  function toggle({ item, taken, at }) {
    const before = taken ? { at } : null
    const next = taken ? null : markNow()
    save(item, next)
    undo.offer(next ? `Marcou ${item.name}.` : `Desmarcou ${item.name}.`, () => save(item, before))
  }

  return (
    <div className={className}>
      <div className="jf-surface overflow-hidden rounded-3xl">
        <Header plan={plan} />
        {unknown && (
          <p role="status" className="mx-5 mb-2 rounded-2xl bg-secondary/60 px-4 py-3 text-[14px] text-secondary-foreground">
            Sem internet e sem cópia de hoje neste aparelho. O que você marcar fica guardado e sobe quando a rede voltar.
          </p>
        )}
        {plan.groups.map((group) => (
          <div key={group.id} role="group" aria-labelledby={`momento-${group.id}`} className="pt-2">
            <p id={`momento-${group.id}`} className="px-5 pb-1 text-[13px] font-semibold text-muted-foreground">
              {group.label}
            </p>
            <ul className="divide-y divide-border/50">
              {group.entries.map((entry) => (
                <Row key={entry.item.id} entry={entry} onToggle={toggle} />
              ))}
            </ul>
          </div>
        ))}
        {plan.asNeeded.length > 0 && (
          <div role="group" aria-labelledby="se-precisar" className="mt-2 border-t border-border/70 px-5 pb-5 pt-4">
            <p id="se-precisar" className="text-[13px] font-semibold text-muted-foreground">
              Se precisar
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {plan.asNeeded.map((entry) => (
                <Chip key={entry.item.id} pressed={entry.taken} onClick={() => toggle(entry)} className="max-w-full">
                  {entry.taken && <Check className="size-4 shrink-0" strokeWidth={2.75} aria-hidden="true" />}
                  <span className="truncate">{entry.item.name}</span>
                </Chip>
              ))}
            </div>
          </div>
        )}
        {!plan.asNeeded.length && plan.groups.length > 0 && <div className="h-2" aria-hidden="true" />}
      </div>
      {error && (
        <div className="mt-2 px-1">
          <ErrorLine>{error}</ErrorLine>
        </div>
      )}
      <UndoToast undo={undo} onClose={undo.clear} />
    </div>
  )
}
