import { useState } from 'react'
import { Link } from 'react-router'
import { Dumbbell, Trophy } from 'lucide-react'
import { BarChart } from '@/components/BarChart'
import { Chip } from '@/components/Chip'
import { Button } from '@/components/ui/button'
import { averageDuration, bucketOf, coverage, periodPhrase, previousPeriod, recordsOf, weeklySeries } from '@/lib/reports/training'
import { formatDayMonth } from '@/lib/training/dates'
import { formatDuration, formatRecordBefore, formatRecordValue, formatVolume } from '@/lib/training/format'
import { PR_LABELS } from '@/lib/training/records'
import { streakWeeks } from '@/lib/training/stats'
import { plural } from '@/lib/utils'
import { formatInt, shortDate, splitUnit } from './format'
import { TrainingStreak } from './TrainingStreak'
import { MonthCalendar } from './MonthCalendar'
import { EmptyReport, ReportCard, ReportNote, Stat } from './parts'

// Os relatórios ainda não contam todas as sessões (resumo de antes deles, sem recálculo): avisa.
export function CoverageNote({ reports, training, className }) {
  const state = coverage(reports, training)
  if (state.complete) return null
  return (
    <ReportNote className={className}>
      Os relatórios contam {state.counted} de {plural(state.total, 'treino', 'treinos')}. Os mais antigos entram quando o resumo for refeito.
    </ReportNote>
  )
}

function Numbers({ bucket, previous, period, streak, calendar, today }) {
  const [duration, durationUnit] = splitUnit(formatDuration(averageDuration(bucket)))
  const [volume, volumeUnit] = bucket.volumeKg > 0 ? splitUnit(formatVolume(bucket.volumeKg)) : ['–', '']
  const before = previousPeriod(period)
  return (
    <section aria-label="Números do período" className="jf-surface rounded-3xl p-5">
      <TrainingStreak calendar={calendar} today={today} className="mb-4 border-b border-border/70 pb-4" />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
        <Stat value={bucket.sessions} label={bucket.sessions === 1 ? 'treino' : 'treinos'} />
        <Stat value={volume} unit={volumeUnit} label={bucket.volumeKg > 0 ? 'volume' : 'volume (sem carga)'} />
        <Stat value={formatInt(bucket.sets)} label={bucket.sets === 1 ? 'série' : 'séries'} />
        <Stat value={duration} unit={durationUnit} label={bucket.timed < bucket.sessions && bucket.timed ? `duração média (${bucket.timed} com tempo)` : 'duração média'} />
        <Stat value={streak} label={streak === 1 ? 'semana seguida' : 'semanas seguidas'} />
        <Stat value={bucket.prs} label={bucket.prs === 1 ? 'recorde' : 'recordes'} />
      </dl>
      {before && (
        <p className="mt-5 border-t border-border/70 pt-3 text-[14px] text-muted-foreground">
          {period.id === 'semana' ? 'Semana passada' : 'Mês passado'}:{' '}
          {previous.sessions ? (
            <>
              <span className="jf-num text-[16px] text-foreground">{previous.sessions}</span> {previous.sessions === 1 ? 'treino' : 'treinos'}
              {previous.volumeKg > 0 && (
                <>
                  {' · '}
                  <span className="jf-num text-[16px] text-foreground">{splitUnit(formatVolume(previous.volumeKg))[0]}</span> kg
                </>
              )}
            </>
          ) : (
            'nenhum treino'
          )}
        </p>
      )}
    </section>
  )
}

// Volume (ou séries, sem carga) por semana ISO: as do período em ouro.
function WeeklyChart({ reports, period, today }) {
  const volume = weeklySeries(reports, period, today, 'volumeKg')
  const hasVolume = volume.some((bar) => bar.value > 0)
  const [choice, setChoice] = useState('volumeKg')
  const metric = hasVolume ? choice : 'sets'
  const series = metric === 'volumeKg' ? volume : weeklySeries(reports, period, today, 'sets')
  const format = (value) => (metric === 'volumeKg' ? formatVolume(value) : `${formatInt(value)} ${value === 1 ? 'série' : 'séries'}`)
  const step = Math.max(1, Math.round(series.length / 4))
  const bars = series.map((bar, index) => ({
    key: bar.key,
    value: bar.value,
    tone: bar.highlight ? 'gold' : 'soft',
    label: (series.length - 1 - index) % step === 0 ? shortDate(bar.start) : null,
    strong: bar.current,
  }))
  const peak = series.reduce((best, bar) => (bar.value > (best?.value ?? 0) ? bar : best), null)
  const current = series.at(-1)
  const title = metric === 'volumeKg' ? 'Volume por semana' : 'Séries por semana'
  return (
    <ReportCard
      id="semanas-titulo"
      title={title}
      aside={
        hasVolume && (
          <div role="group" aria-label="O que o gráfico mostra" className="flex gap-1.5">
            <Chip pressed={metric === 'volumeKg'} onClick={() => setChoice('volumeKg')} className="px-3.5">
              Volume
            </Chip>
            <Chip pressed={metric === 'sets'} onClick={() => setChoice('sets')} className="px-3.5">
              Séries
            </Chip>
          </div>
        )
      }
    >
      <BarChart
        bars={bars}
        label={`${title}, ${series.length} semanas até a atual. Esta semana: ${format(current.value)}.${peak ? ` Maior: ${format(peak.value)} na semana de ${formatDayMonth(peak.start)}.` : ''}`}
        caption={
          <>
            <span>
              esta semana <span className="jf-num text-[15px] text-foreground">{format(current.value)}</span>
            </span>
            {peak && (
              <span>
                maior <span className="jf-num text-[15px] text-foreground">{format(peak.value)}</span>
              </span>
            )}
          </>
        }
      />
      <p className="mt-2 text-[12px] text-muted-foreground">
        {period.id === 'geral' ? 'Cada barra é uma semana, de segunda a domingo.' : `Em ouro, ${period.id === 'semana' ? 'a semana atual' : 'as semanas do mês'}; cada barra vai de segunda a domingo.`}
      </p>
    </ReportCard>
  )
}

const VISIBLE_RECORDS = 5

function Records({ reports, period, total }) {
  const [open, setOpen] = useState(false)
  const records = recordsOf(reports, period)
  const shown = open ? records : records.slice(0, VISIBLE_RECORDS)
  return (
    <ReportCard id="recordes-titulo" title="Recordes" aside={total > 0 && <span className="jf-num text-[17px] text-primary">{total}</span>}>
      {records.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">Nenhum recorde {periodPhrase(period)}.</p>
      ) : (
        <>
          <ul className="-mx-1 divide-y divide-border/70">
            {shown.map((record, index) => {
              const before = formatRecordBefore(record)
              return (
                <li key={`${record.sessionId}-${record.exerciseId}-${record.kind}-${index}`} className="flex items-start gap-3 px-1 py-3">
                  <Trophy className="mt-0.5 size-[18px] shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug [overflow-wrap:anywhere]">{record.name}</p>
                    <div className="mt-1 flex items-baseline justify-between gap-3">
                      <p className="min-w-0 text-[13px] text-muted-foreground">
                        {PR_LABELS[record.kind] ?? 'Recorde'} · {formatDayMonth(record.date)}
                        {before ? ` · antes ${before}` : ''}
                      </p>
                      <span className="jf-num shrink-0 text-[1.25rem] leading-none text-primary">{formatRecordValue(record)}</span>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          {records.length > VISIBLE_RECORDS && (
            <Button variant="ghost" size="sm" className="-ml-2 mt-1" onClick={() => setOpen(!open)} aria-expanded={open}>
              {open ? 'Mostrar menos' : `Ver os ${records.length} recordes`}
            </Button>
          )}
          {period.id === 'geral' && total > records.length && <p className="mt-2 text-[12px] text-muted-foreground">Aparecem os {records.length} mais recentes.</p>}
        </>
      )}
    </ReportCard>
  )
}

// Aba Treino: números do período, calendário do mês, volume por semana e recordes.
export function TrainingReport({ reports, training, period, today, own }) {
  const bucket = bucketOf(reports, period)
  const before = previousPeriod(period)
  const streak = streakWeeks(training?.calendar, today)
  // Nenhum treino nos relatórios: um aviso só, sem calendário e gráfico vazios. Quem já treinou antes dos
  // relatórios existirem vê o aviso de cobertura (os antigos entram com o recálculo).
  if (!(reports?.total?.sessions > 0)) {
    if (training?.totalSessions > 0) return <CoverageNote reports={reports} training={training} />
    return (
      <EmptyReport
        title="Nenhum treino ainda"
        action={
          own && (
            <Button asChild variant="secondary">
              <Link to="/">
                <Dumbbell />
                Ver o treino de hoje
              </Link>
            </Button>
          )
        }
      >
        Quando um treino for concluído, aparecem aqui os números da semana, o calendário do mês, o volume por semana e os recordes.
      </EmptyReport>
    )
  }
  return (
    <div className="space-y-4">
      <CoverageNote reports={reports} training={training} />
      {bucket.sessions > 0 ? (
        <Numbers bucket={bucket} previous={bucketOf(reports, before)} period={period} streak={streak} calendar={training?.calendar} today={today} />
      ) : (
        <EmptyReport
          title={`Nenhum treino ${periodPhrase(period)}`}
          action={
            own && (
              <Button asChild variant="secondary">
                <Link to="/">
                  <Dumbbell />
                  Ver o treino de hoje
                </Link>
              </Button>
            )
          }
        >
          {streak > 0 ? `${plural(streak, 'semana seguida', 'semanas seguidas')} com treino até agora.` : 'Quando um treino for concluído, os números aparecem aqui.'}
        </EmptyReport>
      )}
      <MonthCalendar reports={reports} today={today} own={own} />
      <WeeklyChart reports={reports} period={period} today={today} />
      <Records reports={reports} period={period} total={bucket.prs} />
    </div>
  )
}
