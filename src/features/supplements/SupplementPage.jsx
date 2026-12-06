import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ChevronLeft, ChevronRight, Pause, PencilLine, Play } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { useToday } from '@/features/food/shared'
import { errorMessage } from '@/lib/errors'
import { lastTaken, monthReport, monthsOf, streakOf, windowStartMonth } from '@/lib/supplements/history'
import { isAsNeeded, isMedication, itemLine, kindLabel } from '@/lib/supplements/model'
import { formatLongDate, formatMonth, monthKey, relativeDay } from '@/lib/training/dates'
import { cn, plural } from '@/lib/utils'
import { useSupplementActions } from './actions'
import { MedicationNotice, UndoToast } from './parts'
import { useSupplementStats, useSupplements } from './queries'
import { markNow, supplementErrorMessage, useUndo } from './shared'
import { SupplementSheet } from './SupplementSheet'

const WEEKDAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']

const BACK = '/suplementos?aba=todos'

function Stat({ value, unit, label }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="mt-1.5 text-[13px] leading-tight text-muted-foreground">{label}</dt>
      <dd className="flex items-baseline gap-1">
        <span className="jf-num text-[2.25rem] leading-none text-foreground">{value}</span>
        {unit && <span className="text-[15px] text-muted-foreground">{unit}</span>}
      </dd>
    </div>
  )
}

// Sequência e % do mês de hoje (itens com previsão) ou as vezes no mês ("quando precisar"), e a última vez.
function Numbers({ item, stats, today }) {
  const month = monthKey(today)
  const report = monthReport(stats, item, month, today)
  const last = lastTaken(stats, item.id)
  const monthName = formatMonth(month).split(' de ')[0].toLowerCase()
  const streak = streakOf(stats, item, today)
  // Sem marcação no resumo: item novo "ainda não marcou"; cadastrado antes da janela, nada nos 12 meses.
  const never = item.since && item.since >= `${windowStartMonth(today)}-01` ? 'ainda não marcou' : 'nenhuma nos últimos 12 meses'
  return (
    <section aria-label="Números do item" className="jf-surface rounded-3xl p-5">
      <dl className="grid grid-cols-2 gap-4">
        {isAsNeeded(item) ? (
          <Stat value={report.takenDays} unit={report.takenDays === 1 ? 'vez' : 'vezes'} label={`em ${monthName}`} />
        ) : (
          <>
            <Stat value={streak} unit={streak === 1 ? 'dia' : 'dias'} label="em sequência" />
            <Stat value={report.pct == null ? '–' : `${report.pct}%`} label={report.due ? `de ${monthName}: ${report.done} de ${plural(report.due, 'dia previsto', 'dias previstos')}` : `de ${monthName}`} />
          </>
        )}
      </dl>
      <p className="mt-4 border-t border-border/70 pt-3 text-[14px] text-muted-foreground">
        Última vez: <span className="font-semibold text-foreground">{last ? relativeDay(last, today) : never}</span>
      </p>
    </section>
  )
}

// Calendário do mês: dia tomado em ouro, hoje com contorno, dia fora da frequência (ou antes do cadastro)
// apagado. O dono toca num dia (até hoje) para marcar ou desmarcar; as setas andam pelos 12 meses guardados.
function Calendar({ item, stats, today, onToggle }) {
  const months = monthsOf(stats, item, today)
  const [picked, setPicked] = useState(null)
  const month = picked && months.includes(picked) ? picked : months.at(-1)
  const position = months.indexOf(month)
  const report = monthReport(stats, item, month, today)
  const summary = [
    report.takenDays ? plural(report.takenDays, 'dia tomado', 'dias tomados') : 'Nenhum dia tomado',
    report.pct != null ? `${report.pct}% dos previstos` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <section aria-labelledby="calendario-item" className="jf-surface mt-4 rounded-3xl px-3 pb-4 pt-3">
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="Mês anterior" disabled={position <= 0} onClick={() => setPicked(months[position - 1])}>
          <ChevronLeft />
        </Button>
        <div className="min-w-0 flex-1 text-center">
          <h2 id="calendario-item" className="text-[15px] font-semibold">
            {formatMonth(month)}
          </h2>
          <p className="text-[13px] text-muted-foreground" aria-live="polite">
            {summary}
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Mês seguinte" disabled={position >= months.length - 1} onClick={() => setPicked(months[position + 1])}>
          <ChevronRight />
        </Button>
      </div>

      <div aria-hidden="true" className="mt-3 grid grid-cols-7 text-center text-[12px] text-muted-foreground">
        {WEEKDAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <ol aria-label={`Dias de ${formatMonth(month).toLowerCase()}`} className="mt-1 grid grid-cols-7 gap-y-1">
        {report.cells.map((cell) => {
          if (!cell.inMonth) return <li key={cell.date} aria-hidden="true" />
          const dim = !cell.taken && !cell.today && (cell.future || cell.before || !cell.scheduled)
          const circle = cn(
            'jf-num grid size-10 place-items-center rounded-full text-[15px]',
            cell.taken && 'bg-primary text-primary-foreground',
            cell.taken && cell.today && 'shadow-[0_0_0_2px_hsl(var(--card)),0_0_0_3.5px_hsl(var(--primary))]',
            !cell.taken && cell.today && 'text-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]',
            dim && 'text-muted-foreground/80',
            !cell.taken && !cell.today && !dim && 'text-secondary-foreground',
          )
          if (cell.future) {
            return (
              <li key={cell.date} aria-hidden="true" className="flex h-12 items-center justify-center">
                <span className={circle}>{cell.day}</span>
              </li>
            )
          }
          return (
            <li key={cell.date} className="min-w-0">
              <button
                type="button"
                aria-pressed={cell.taken}
                aria-label={`${formatLongDate(cell.date)}${cell.today ? ', hoje' : ''}`}
                onClick={() => onToggle(cell)}
                className="jf-press flex h-12 w-full items-center justify-center rounded-2xl transition-colors duration-150 ease-out hover:bg-secondary/60"
              >
                <span className={circle}>{cell.day}</span>
              </button>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 px-2 text-[12px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-primary" />
          tomado
        </span>
        {item.schedule?.type === 'dias' && <span>apagado: fora dos dias do item</span>}
        <span>Toque num dia para marcar ou desmarcar.</span>
      </p>
    </section>
  )
}

// /suplementos/:itemId — o item: sequência, % do mês e última vez (do resumo, 1 leitura), o calendário que
// também marca dias que passaram, editar e pausar.
export function SupplementPage() {
  const { itemId } = useParams()
  const { user } = useAuth()
  const uid = user.uid
  const navigate = useNavigate()
  const today = useToday()
  const items = useSupplements(uid)
  const stats = useSupplementStats(uid)
  const actions = useSupplementActions(uid)
  const undo = useUndo()
  const [sheet, setSheet] = useState(null)
  const [error, setError] = useState(null)

  if (items.isPending) {
    return (
      <>
        <BackLink to={BACK}>Suplementos</BackLink>
        <LoadingLine>Abrindo o item</LoadingLine>
      </>
    )
  }
  if (items.isError) {
    return (
      <>
        <BackLink to={BACK}>Suplementos</BackLink>
        <ErrorBlock message={errorMessage(items.error)} onRetry={() => items.refetch()} />
      </>
    )
  }
  // A exclusão otimista tira o item da lista antes de o servidor responder à folha.
  const item = items.data.find((entry) => entry.id === itemId) ?? (sheet?.item?.id === itemId ? sheet.item : null)
  if (!item) {
    return (
      <>
        <BackLink to={BACK}>Suplementos</BackLink>
        <h1 className="jf-display mt-4 text-[2.5rem]">Item não encontrado</h1>
        <p className="mt-2 text-muted-foreground">Ele foi excluído. Volte para a lista.</p>
      </>
    )
  }

  function save(date, entry) {
    setError(null)
    actions.mark(item, date, entry).catch((err) => setError(supplementErrorMessage(err)))
  }

  function toggle(cell) {
    const next = cell.taken ? null : markNow()
    save(cell.date, next)
    const when = relativeDay(cell.date, today)
    undo.offer(next ? `Marcou ${when}.` : `Desmarcou ${when}.`, () => save(cell.date, cell.taken ? markNow() : null))
  }

  let history
  if (stats.isPending && stats.fetchStatus !== 'idle') history = <LoadingLine>Carregando o histórico</LoadingLine>
  else if (stats.isError) history = <ErrorBlock message={errorMessage(stats.error)} onRetry={() => stats.refetch()} />
  else {
    history = (
      <>
        <Numbers item={item} stats={stats.data} today={today} />
        <Calendar item={item} stats={stats.data} today={today} onToggle={toggle} />
      </>
    )
  }

  return (
    <>
      <BackLink to={BACK}>Suplementos</BackLink>
      <header className="mb-5 mt-3">
        <h1 className="jf-display text-[2.5rem] leading-[0.95] [overflow-wrap:anywhere]">{item.name}</h1>
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Sobre o item">
          {[kindLabel(item.kind), ...itemLine(item).split(' · ')].map((label, index) => (
            <li key={`${index}-${label}`} className="rounded-full bg-secondary px-3 py-1.5 text-[13px] font-medium text-secondary-foreground">
              {label}
            </li>
          ))}
          {!item.active && <li className="rounded-full bg-primary/[0.14] px-3 py-1.5 text-[13px] font-semibold text-primary">Pausado</li>}
        </ul>
        {item.note && <p className="mt-3 max-w-[60ch] text-[15px] text-secondary-foreground">{item.note}</p>}
      </header>

      {history}
      {error && (
        <div className="mt-3 px-1">
          <ErrorLine>{error}</ErrorLine>
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setSheet({ item })}>
          <PencilLine />
          Editar
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setError(null)
            actions.setActive(item, !item.active).catch((err) => setError(supplementErrorMessage(err)))
          }}
        >
          {item.active ? <Pause /> : <Play />}
          {item.active ? 'Pausar' : 'Ativar'}
        </Button>
      </div>
      {!item.active && <p className="mt-3 px-1 text-[13px] text-muted-foreground">Pausado não aparece no Hoje. O histórico fica.</p>}
      {isMedication(item) && <MedicationNotice className="mt-6 px-1" />}

      <UndoToast undo={undo} onClose={undo.clear} />
      <SupplementSheet
        target={sheet}
        onClose={() => setSheet(null)}
        onSave={async (form) => {
          await actions.update(item, form)
          setSheet(null)
        }}
        onToggleActive={async () => {
          await actions.setActive(item, !item.active)
          setSheet(null)
        }}
        onDelete={async () => {
          await actions.remove(item)
          setSheet(null)
          navigate(BACK, { replace: true })
        }}
      />
    </>
  )
}
