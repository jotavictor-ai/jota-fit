import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronRight, Plus } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { PillTabs, TabPanel } from '@/components/PillTabs'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { useToday } from '@/features/food/shared'
import { errorMessage } from '@/lib/errors'
import { isMedication, itemLine, reorder, sortItems } from '@/lib/supplements/model'
import { formatLongDate } from '@/lib/training/dates'
import { cn, plural } from '@/lib/utils'
import { useSupplementActions } from './actions'
import { SupplementChecklist } from './Checklist'
import { KindTag, MedicationNotice } from './parts'
import { useSupplements } from './queries'
import { soon } from './shared'
import { SupplementSheet } from './SupplementSheet'

const TABS = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'todos', label: 'Todos' },
]

const BACK = { '/': 'Hoje', '/perfil': 'Perfil' }

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

// Linha da lista: nome (e "Remédio"), dose · momento · frequência; abre o item. Ordenando, as setas.
function ItemRow({ item, ordering, index, count, onMove }) {
  return (
    <li className="flex items-center">
      <Link
        to={`/suplementos/${item.id}`}
        className={cn(
          'flex min-h-[4.25rem] min-w-0 flex-1 items-center gap-3 py-3 pl-5 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2',
          ordering ? 'pr-2' : 'pr-4',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className={cn('truncate font-semibold', !item.active && 'text-secondary-foreground')}>{item.name}</span>
            <KindTag kind={item.kind} />
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{itemLine(item)}</span>
        </span>
        {!ordering && <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
      </Link>
      {ordering && (
        <div className="flex shrink-0 pr-2">
          <button
            type="button"
            aria-label={`Subir ${item.name}`}
            disabled={index === 0}
            onClick={() => onMove(index, -1)}
            className="grid size-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground disabled:opacity-30"
          >
            <ArrowUp className="size-[18px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Descer ${item.name}`}
            disabled={index === count - 1}
            onClick={() => onMove(index, 1)}
            className="grid size-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground disabled:opacity-30"
          >
            <ArrowDown className="size-[18px]" aria-hidden="true" />
          </button>
        </div>
      )}
    </li>
  )
}

function ItemList({ items, ordering, onMove, label }) {
  return (
    <ul aria-label={label} className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
      {items.map((item, index) => (
        <ItemRow key={item.id} item={item} ordering={ordering} index={index} count={items.length} onMove={onMove} />
      ))}
    </ul>
  )
}

function Empty({ onCreate }) {
  return (
    <div className="jf-surface rounded-3xl p-6">
      <p className="text-lg font-semibold">Nenhum suplemento ou remédio ainda</p>
      <p className="mt-1 max-w-[60ch] text-muted-foreground">
        Cadastre o que você toma, com a dose como está no rótulo ou na receita, a hora do dia e os dias. No Hoje, marcar é um toque.
      </p>
      <Button className="mt-5" onClick={onCreate}>
        <Plus />
        Cadastrar
      </Button>
    </div>
  )
}

// Todos: cadastrar, ordenar (setas), os ativos e os pausados. Cada linha abre o item.
function AllItems({ items, onCreate, actions }) {
  const [ordering, setOrdering] = useState(false)
  const [error, setError] = useState(null)
  const active = sortItems(items).filter((item) => item.active)
  const paused = sortItems(items).filter((item) => !item.active)

  function move(list) {
    return (index, direction) => {
      setError(null)
      actions.reorder(reorder(list, index, direction)).catch((err) => setError(errorMessage(err)))
    }
  }

  return (
    <>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={onCreate}>
          <Plus />
          Cadastrar
        </Button>
        {items.length > 1 && (
          <Button variant="secondary" aria-pressed={ordering} onClick={() => setOrdering(!ordering)}>
            {ordering ? <Check /> : <ArrowUpDown />}
            {ordering ? 'Pronto' : 'Ordenar'}
          </Button>
        )}
      </div>
      {ordering && <p className="mt-3 px-1 text-[13px] text-muted-foreground">A ordem vale para o Hoje, dentro de cada momento do dia.</p>}
      {active.length > 0 ? (
        <div className="mt-4">
          <ItemList items={active} ordering={ordering} onMove={move(active)} label="Ativos" />
        </div>
      ) : (
        <p className="jf-surface mt-4 rounded-3xl px-5 py-4 text-muted-foreground">Tudo pausado: nada aparece no Hoje.</p>
      )}
      {paused.length > 0 && (
        <section aria-labelledby="pausados" className="mt-8">
          <h2 id="pausados" className="jf-display mb-3 text-[1.5rem]">
            Pausados
          </h2>
          <ItemList items={paused} ordering={ordering} onMove={move(paused)} label="Pausados" />
        </section>
      )}
      {error && (
        <div className="mt-3 px-1">
          <ErrorLine>{error}</ErrorLine>
        </div>
      )}
    </>
  )
}

// /suplementos — Hoje (o mesmo check do Hoje) · Todos (cadastrar, ordenar, pausar, excluir). A aba fica no
// endereço; ?novo=1 (convite do Hoje) já abre o cadastro.
export function SupplementsPage() {
  const { user } = useAuth()
  const uid = user.uid
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [from] = useState(() => (BACK[location.state?.from] ? location.state.from : '/'))
  const [sheet, setSheet] = useState(() => (params.get('novo') ? { item: null } : null))
  const today = useToday()
  const items = useSupplements(uid)
  const actions = useSupplementActions(uid)
  const tab = params.get('aba') === 'todos' ? 'todos' : 'hoje'

  // O ?novo=1 vale uma vez (voltar ou recarregar não abre o cadastro de novo).
  useEffect(() => {
    if (params.get('novo')) setParams(tab === 'todos' ? { aba: 'todos' } : {}, { replace: true })
  }, [params, setParams, tab])

  const list = items.data ?? []
  const hasMedication = list.some(isMedication)
  const activeCount = list.filter((item) => item.active).length
  const subtitle = list.length
    ? [plural(activeCount, 'ativo', 'ativos'), list.length > activeCount ? plural(list.length - activeCount, 'pausado', 'pausados') : null].filter(Boolean).join(' · ')
    : 'O que você toma e quando, com o check do dia.'

  let body
  if (items.isPending) body = <LoadingLine>Carregando a lista</LoadingLine>
  else if (items.isError) body = <ErrorBlock message={errorMessage(items.error)} onRetry={() => items.refetch()} />
  else if (!list.length) body = <Empty onCreate={() => setSheet({ item: null })} />
  else {
    body = (
      <>
        <PillTabs tabs={TABS} value={tab} onChange={(id) => setParams(id === 'todos' ? { aba: 'todos' } : {}, { replace: true, preventScrollReset: true })} label="Suplementos e remédios" idPrefix="suplementos" fill />
        <TabPanel idPrefix="suplementos" id={tab} className="mt-4">
          {tab === 'hoje' ? (
            <>
              <p className="mb-3 px-1 text-[13px] text-muted-foreground">{capitalize(formatLongDate(today))}</p>
              {list.some((item) => item.active) ? (
                <SupplementChecklist uid={uid} items={list} date={today} />
              ) : (
                <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">Tudo pausado: nada previsto para hoje. Ative um item em Todos.</p>
              )}
            </>
          ) : (
            <AllItems items={list} actions={actions} onCreate={() => setSheet({ item: null })} />
          )}
        </TabPanel>
      </>
    )
  }

  return (
    <>
      <BackLink to={from}>{BACK[from]}</BackLink>
      <header className="mb-6 mt-4">
        <h1 className="jf-display text-[2.25rem] leading-[0.95]">Suplementos e remédios</h1>
        <p className="mt-2 text-muted-foreground">{subtitle}</p>
      </header>
      {body}
      {hasMedication && <MedicationNotice className="mt-6 px-1" />}

      <SupplementSheet
        target={sheet}
        onClose={() => setSheet(null)}
        onSave={async (form) => {
          await soon(sheet.item ? actions.update(sheet.item, form) : actions.create(form))
          setSheet(null)
        }}
        onToggleActive={async () => {
          await soon(actions.setActive(sheet.item, !sheet.item.active))
          setSheet(null)
        }}
        onDelete={async () => {
          await soon(actions.remove(sheet.item))
          setSheet(null)
        }}
      />
    </>
  )
}

