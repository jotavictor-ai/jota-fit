import { useState } from 'react'
import { useLocation } from 'react-router'
import { ChevronRight, Plus, TrendingDown, TrendingUp } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { Chip } from '@/components/Chip'
import { PageHeader } from '@/components/PageHeader'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { getWeight } from '@/lib/food/store'
import { formatDelta, formatKgValue, formatRate } from '@/lib/food/weight'
import { addDays, formatDayMonth, relativeDay, shortDay } from '@/lib/training/dates'
import { cn } from '@/lib/utils'
import { useWeightActions } from './actions'
import { useBodyStats, useNutritionProfile } from './queries'
import { WeightChart } from './WeightChart'
import { useToday } from './shared'
import { WeightSheet } from './WeightSheet'

const PERIODS = [
  { id: '1m', label: '1M', days: 30 },
  { id: '3m', label: '3M', days: 90 },
  { id: 'all', label: 'Tudo', days: null },
]

function WeightNumber({ label, value, sub, big = false }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="mt-1.5 text-[13px] leading-tight text-muted-foreground">
        {label}
        {sub && <span className="block">{sub}</span>}
      </dt>
      <dd className="flex items-baseline gap-1">
        <span className={cn('jf-num leading-none text-foreground', big ? 'text-[3.25rem]' : 'text-[1.625rem]')}>{value}</span>
        {value !== '—' && <span className="text-[14px] text-muted-foreground">kg</span>}
      </dd>
    </div>
  )
}

// Ritmo semanal em pílula: "−0,4 kg/semana" (sem cor de bom ou ruim: depende do objetivo).
export function RateBadge({ rate, className }) {
  const text = formatRate(rate)
  if (!text) return null
  const Icon = rate < 0 ? TrendingDown : TrendingUp
  return (
    <span className={cn('inline-flex h-8 items-center gap-1.5 rounded-full bg-primary/[0.12] px-3 text-[14px] font-semibold text-primary', className)}>
      {text !== 'estável' && <Icon className="size-4" strokeWidth={2.25} aria-hidden="true" />}
      {text}
    </span>
  )
}

// /peso — padrão Fitfolio: atual, inicial e desejado; gráfico com os registros e a tendência semanal;
// ritmo por semana; lista com editar e excluir. Lê só stats/body (+ a meta para o peso desejado).
export function WeightPage() {
  const { user } = useAuth()
  const location = useLocation()
  // Volta para onde veio: a aba Corpo do Progresso (com o período) ou o Hoje.
  const [back] = useState(() => {
    const from = location.state?.from
    return typeof from === 'string' && from.startsWith('/progresso') ? { to: from, label: 'Progresso' } : { to: '/', label: 'Hoje' }
  })
  const uid = user.uid
  const today = useToday()
  const body = useBodyStats(uid)
  const profile = useNutritionProfile(uid)
  const actions = useWeightActions(uid)
  const [period, setPeriod] = useState('3m')
  const [sheet, setSheet] = useState(null) // { entry? }
  const [loadingEntry, setLoadingEntry] = useState(null)

  async function openEntry(point) {
    setLoadingEntry(point.date)
    // A observação mora no documento do dia (o resumo só guarda data e peso). Sem rede e sem cópia, ela
    // fica desconhecida: salvar mantém a que estava (undefined não grava o campo).
    const full = await getWeight(uid, point.date).catch(() => null)
    setLoadingEntry(null)
    setSheet({ entry: full ?? { ...point, note: undefined } })
  }

  let content
  if (body.isPending) content = <LoadingLine>Carregando seu peso</LoadingLine>
  else if (body.isError) content = <ErrorBlock message={errorMessage(body.error)} onRetry={() => body.refetch()} />
  else if (!body.data?.last) {
    content = (
      <div className="jf-surface rounded-3xl p-6">
        <p className="text-lg font-semibold">Nenhum peso registrado</p>
        <p className="mt-1 max-w-[60ch] text-muted-foreground">Registre o primeiro: o gráfico mostra cada registro e a tendência da semana, que não sobe e desce com a oscilação do dia.</p>
        <Button className="mt-5" onClick={() => setSheet({})}>
          <Plus />
          Registrar peso
        </Button>
      </div>
    )
  } else {
    const stats = body.data
    const target = profile.data?.targetWeightKg ?? null
    const since = PERIODS.find((item) => item.id === period).days
    const entries = stats.recent.filter((entry) => !since || entry.date >= addDays(today, -since))
    const fromStart = stats.first ? stats.last.weightKg - stats.first.weightKg : null
    const toTarget = target ? stats.last.weightKg - target : null
    content = (
      <>
        <section aria-label="Resumo do peso" className="jf-surface rounded-3xl p-5">
          <dl>
            <WeightNumber label={`atual · ${relativeDay(stats.last.date, today)}`} value={formatKgValue(stats.last.weightKg)} big />
          </dl>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <RateBadge rate={stats.weeklyRateKg} />
            {stats.weeklyRateKg == null && <span className="text-[14px] text-muted-foreground">Ritmo semanal aparece com 1 semana de registros.</span>}
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-border/70 pt-4">
            <WeightNumber label="inicial" sub={stats.first ? formatDayMonth(stats.first.date) : null} value={stats.first ? formatKgValue(stats.first.weightKg) : '—'} />
            <WeightNumber label="tendência" sub="média de 7 dias" value={stats.trendKg != null ? formatKgValue(stats.trendKg) : '—'} />
            <WeightNumber label="desejado" sub={toTarget == null ? 'sem meta' : Math.abs(toTarget) < 0.05 ? 'na meta' : `faltam ${formatKgValue(Math.abs(toTarget))} kg`} value={target ? formatKgValue(target) : '—'} />
          </dl>
          {fromStart != null && stats.first.date !== stats.last.date && (
            <p className="mt-4 text-[14px] text-muted-foreground">
              <span className="jf-num text-[17px] text-foreground">{formatDelta(fromStart)}</span> desde {formatDayMonth(stats.first.date)}
            </p>
          )}
        </section>

        <section aria-labelledby="grafico-peso" className="jf-surface mt-4 rounded-3xl p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="grafico-peso" className="text-[15px] font-semibold">
              Evolução
            </h2>
            <div role="group" aria-label="Período" className="flex gap-1.5">
              {PERIODS.map((item) => (
                <Chip key={item.id} pressed={period === item.id} onClick={() => setPeriod(item.id)} className="px-3.5">
                  {item.label}
                </Chip>
              ))}
            </div>
          </div>
          {entries.length ? <WeightChart entries={entries} targetKg={target} /> : <p className="py-6 text-center text-muted-foreground">Nenhum registro nesse período.</p>}
        </section>

        <Button size="lg" className="mt-4 h-14 w-full text-base" onClick={() => setSheet({})}>
          <Plus />
          Registrar peso
        </Button>

        <section aria-labelledby="registros-peso" className="mt-8">
          <h2 id="registros-peso" className="jf-display mb-3 text-[1.75rem]">
            Registros
          </h2>
          <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
            {[...stats.recent].reverse().map((entry, index, list) => {
              const previous = list[index + 1]
              const diff = previous ? entry.weightKg - previous.weightKg : null
              return (
                <li key={entry.date}>
                  <button
                    type="button"
                    onClick={() => openEntry(entry)}
                    disabled={loadingEntry === entry.date}
                    className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
                  >
                    <span className="min-w-0 flex-1 text-[15px]">{shortDay(entry.date, today)}</span>
                    {diff != null && Math.abs(diff) >= 0.05 && <span className="text-[13px] text-muted-foreground">{formatDelta(diff)}</span>}
                    <span className="jf-num w-14 shrink-0 text-right text-[19px]">{formatKgValue(entry.weightKg)}</span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
          {stats.recent.length >= 90 && <p className="mt-2 px-1 text-[13px] text-muted-foreground">Aparecem os últimos 90 registros.</p>}
        </section>
      </>
    )
  }

  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>
      <PageHeader title="Peso" subtitle="Cada registro e a tendência da semana." />
      {content}
      <WeightSheet
        open={Boolean(sheet)}
        entry={sheet?.entry}
        lastKg={body.data?.last?.weightKg}
        today={today}
        onClose={() => setSheet(null)}
        onSave={async (entry) => {
          await actions.register(entry)
          setSheet(null)
        }}
        onDelete={
          sheet?.entry
            ? async () => {
                await actions.remove(sheet.entry.date)
                setSheet(null)
              }
            : undefined
        }
      />
    </>
  )
}
