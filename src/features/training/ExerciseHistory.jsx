import { useState } from 'react'
import { History } from 'lucide-react'
import { Chip } from '@/components/Chip'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { LineChart } from '@/components/LineChart'
import { errorMessage } from '@/lib/errors'
import { formatDistance, formatKg, formatNumber, formatSeconds } from '@/lib/program/model'
import { addDays, formatDayMonth, localDateKey, relativeDay, shortDay } from '@/lib/training/dates'
import { formatSet, formatVolume, headline } from '@/lib/training/format'
import { topSet } from '@/lib/training/metrics'
import { lastProgress } from '@/lib/training/stats'
import { cn } from '@/lib/utils'
import { useExerciseStats } from './queries'
import { EvolutionBadge } from './session/ExercisePanel'

const PERIODS = [
  { id: '1m', label: '1M', days: 30 },
  { id: '3m', label: '3M', days: 90 },
  { id: 'all', label: 'Tudo', days: null },
]

const ONE_DECIMAL = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

// O que o gráfico mostra por tipo de registro.
function metricsFor(tracking, hasWeight) {
  if (tracking === 'duration') return [{ id: 'time', label: 'Tempo', key: 'topDurationSec', format: formatSeconds }]
  if (tracking === 'distance') return [{ id: 'distance', label: 'Distância', key: 'topDistanceM', format: formatDistance }]
  if (tracking === 'reps' || !hasWeight) return [{ id: 'reps', label: 'Reps', key: 'topReps', format: (value) => `${formatNumber(value)} reps` }]
  return [
    { id: 'load', label: 'Carga', key: 'topWeightKg', format: formatKg },
    { id: 'e1rm', label: '1RM estimado', key: 'e1rm', format: (value) => `${ONE_DECIMAL.format(value)} kg` },
  ]
}

function bestMarks(best, tracking) {
  const date = (kind) => (best.dates?.[kind] ? formatDayMonth(best.dates[kind]) : null)
  if (tracking === 'duration') return [{ label: 'Mais tempo', value: formatSeconds(best.durationSec ?? 0), date: date('durationSec') }]
  if (tracking === 'distance') return [{ label: 'Mais longe', value: formatDistance(best.distanceM ?? 0), date: date('distanceM') }]
  if (tracking === 'reps' || !(best.weightKg > 0)) return [{ label: 'Mais reps', value: `${best.reps ?? 0}`, date: date('reps') }]
  return [
    { label: 'Melhor carga', value: `${formatKg(best.weightKg)} × ${best.reps}`, date: date('weightKg') },
    { label: '1RM estimado', value: `${ONE_DECIMAL.format(best.e1rm ?? 0)} kg`, date: date('e1rm') },
    { label: 'Maior volume', value: formatVolume(best.volumeKg ?? 0), date: date('volumeKg') },
  ]
}

// Aba Histórico do exercício: só o exerciseStats (1 leitura) — última vez, melhores marcas, gráfico e séries.
export function ExerciseHistory({ ownerUid, exerciseId, tracking, mine }) {
  const query = useExerciseStats(ownerUid, exerciseId)
  const [period, setPeriod] = useState('3m')
  const [metricId, setMetricId] = useState(null)
  const today = localDateKey()

  if (query.isPending) return <LoadingLine>Carregando o histórico</LoadingLine>
  if (query.isError) return <ErrorBlock message={errorMessage(query.error)} onRetry={() => query.refetch()} />

  const stats = query.data
  if (!stats?.last) {
    return (
      <div className="jf-surface rounded-3xl p-6">
        <History className="size-6 text-primary" strokeWidth={1.75} aria-hidden="true" />
        <p className="mt-4 text-lg font-semibold">Nenhuma sessão com este exercício ainda</p>
        <p className="mt-1 max-w-[60ch] text-muted-foreground">
          {mine
            ? 'Quando você concluir um treino com ele, a carga e as repetições de cada vez aparecem aqui.'
            : 'Quando o aluno concluir um treino com ele, a carga e as repetições de cada vez aparecem aqui.'}
        </p>
      </div>
    )
  }

  const top = topSet(stats.last.sets)
  const big = headline(top, tracking)
  const history = stats.history ?? []
  const hasWeight = history.some((entry) => entry.topWeightKg > 0)
  const metrics = metricsFor(tracking, hasWeight)
  const metric = metrics.find((item) => item.id === metricId) ?? metrics[0]
  const days = PERIODS.find((item) => item.id === period).days
  const since = days ? addDays(today, -days) : null
  const points = history
    .filter((entry) => !since || entry.date >= since)
    .map((entry) => ({ date: entry.date, value: entry[metric.key] }))
    .filter((point) => typeof point.value === 'number' && point.value > 0)
  const recent = [...history].reverse().slice(0, 10)

  return (
    <div className="space-y-4">
      <section aria-label="Última vez" className="jf-surface rounded-3xl p-5">
        <div className="flex items-start justify-between gap-3">
          {big && (
            <p className="flex items-baseline gap-1.5">
              <span className="jf-num text-[3.5rem] leading-[0.85]">{big.value}</span>
              {big.unit && <span className="text-lg text-muted-foreground">{big.unit}</span>}
            </p>
          )}
          <EvolutionBadge progress={lastProgress(stats, tracking)} />
        </div>
        <p className="mt-2 text-[13px] text-muted-foreground">
          última vez · {formatSet(top, tracking)} · {shortDay(stats.last.date, today)}
        </p>
        <dl className={cn('mt-5 grid gap-3 border-t border-border/70 pt-4', bestMarks(stats.best ?? {}, tracking).length > 1 && 'grid-cols-3')}>
          {bestMarks(stats.best ?? {}, tracking).map((mark) => (
            <div key={mark.label} className="flex min-w-0 flex-col-reverse">
              <dt className="mt-1 text-[12px] leading-tight text-muted-foreground">
                {mark.label}
                {mark.date && <span className="block">{mark.date}</span>}
              </dt>
              <dd className="jf-num truncate text-[1.25rem] leading-none text-foreground">{mark.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="grafico-titulo" className="jf-surface rounded-3xl p-5">
        <h3 id="grafico-titulo" className="sr-only">
          Evolução
        </h3>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {metrics.length > 1 ? (
            <div role="group" aria-label="O que o gráfico mostra" className="flex gap-2">
              {metrics.map((item) => (
                <Chip key={item.id} pressed={metric.id === item.id} onClick={() => setMetricId(item.id)}>
                  {item.label}
                </Chip>
              ))}
            </div>
          ) : (
            <p className="text-[15px] font-semibold">{metric.label}</p>
          )}
          <div role="group" aria-label="Período" className="flex gap-1.5">
            {PERIODS.map((item) => (
              <Chip key={item.id} pressed={period === item.id} onClick={() => setPeriod(item.id)} className="px-3.5">
                {item.label}
              </Chip>
            ))}
          </div>
        </div>
        <div className="mt-4">
          {points.length ? (
            <LineChart
              points={points}
              format={metric.format}
              label={`${metric.label} por sessão, de ${formatDayMonth(points[0].date)} a ${formatDayMonth(points.at(-1).date)}: ${points.map((point) => metric.format(point.value)).join(', ')}`}
            />
          ) : (
            <p className="py-6 text-center text-muted-foreground">Nenhuma sessão nesse período.</p>
          )}
        </div>
      </section>

      <section aria-labelledby="sessoes-titulo">
        <h3 id="sessoes-titulo" className="jf-display mb-3 mt-6 text-[1.5rem]">
          Últimas sessões
        </h3>
        <ul className="jf-surface divide-y divide-border/70 rounded-3xl">
          {recent.map((entry) => (
            <li key={entry.sessionId} className="px-5 py-3.5">
              <p className="text-[13px] text-muted-foreground">{relativeDay(entry.date, today)}</p>
              <p className="mt-1 flex flex-wrap gap-x-2 text-[15px] leading-relaxed">
                {entry.sets.map((set, index) => (
                  <span key={index} className={cn('whitespace-nowrap', set.type === 'warmup' && 'text-muted-foreground')}>
                    {index > 0 && (
                      <span className="mr-2 text-muted-foreground" aria-hidden="true">
                        ·
                      </span>
                    )}
                    {formatSet(set, tracking)}
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ul>
        {history.length < (stats.count ?? 0) && (
          <p className="mt-2 px-1 text-[13px] text-muted-foreground">O gráfico guarda as últimas {history.length} sessões deste exercício.</p>
        )}
      </section>
    </div>
  )
}
