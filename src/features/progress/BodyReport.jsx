import { Link, useLocation } from 'react-router'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { RateBadge } from '@/features/food/WeightPage'
import { WeightChart } from '@/features/food/WeightChart'
import { weightReport } from '@/lib/reports/body'
import { periodPhrase } from '@/lib/reports/training'
import { formatDelta, formatKgValue } from '@/lib/food/weight'
import { formatDayMonth, relativeDay } from '@/lib/training/dates'
import { splitUnit } from './format'
import { EmptyReport, ReportCard } from './parts'

function Kg({ value }) {
  return (
    <>
      <span className="jf-num text-[1.625rem] leading-none text-foreground">{value}</span> <span className="text-[14px] text-muted-foreground">kg</span>
    </>
  )
}

// Aba Corpo: peso atual, variação no período, ritmo semanal e meta (o mesmo stats/body da tela /peso).
export function BodyReport({ body, profile, period, today, own }) {
  // O Peso volta para cá (mesma aba e período).
  const location = useLocation()
  const from = { from: `${location.pathname}${location.search}` }
  if (!body?.last) {
    return (
      <EmptyReport
        art="peso"
        title="Nenhum peso registrado"
        action={
          own && (
            <Button asChild>
              <Link to="/peso" state={from}>
                <Plus />
                Registrar peso
              </Link>
            </Button>
          )
        }
      >
        {own ? 'Registre o primeiro: o gráfico mostra cada pesagem e a tendência da semana.' : 'Quando houver pesagem, a evolução aparece aqui.'}
      </EmptyReport>
    )
  }

  const report = weightReport(body, period, today)
  const target = profile?.targetWeightKg ?? null
  const toTarget = target ? body.last.weightKg - target : null
  const phrase = periodPhrase(period) === 'até agora' ? 'desde o início' : periodPhrase(period)

  return (
    <div className="space-y-4">
      <section aria-label="Resumo do peso" className="jf-surface rounded-3xl p-5">
        <p className="flex items-baseline gap-1">
          <span className="jf-num text-[3.25rem] leading-none">{formatKgValue(body.last.weightKg)}</span>
          <span className="text-[15px] text-muted-foreground">kg</span>
        </p>
        <p className="mt-1.5 text-[13px] text-muted-foreground">atual · {relativeDay(body.last.date, today)}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <RateBadge rate={body.weeklyRateKg} />
          {body.weeklyRateKg == null && <span className="text-[14px] text-muted-foreground">O ritmo semanal aparece com 1 semana de pesagens.</span>}
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-border/70 pt-4">
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="mt-1.5 text-[13px] leading-tight text-muted-foreground">
              variação {phrase}
              {report.delta != null && <span className="block">desde {formatDayMonth(report.base.date)}</span>}
            </dt>
            <dd className="text-[15px] text-muted-foreground">
              {report.delta != null ? <Kg value={splitUnit(formatDelta(report.delta))[0]} /> : report.entries.length ? 'Só uma pesagem' : `Sem pesagem ${periodPhrase(period)}`}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="mt-1.5 text-[13px] leading-tight text-muted-foreground">
              peso desejado
              {toTarget != null && <span className="block">{Math.abs(toTarget) < 0.05 ? 'chegou' : `faltam ${formatKgValue(Math.abs(toTarget))} kg`}</span>}
            </dt>
            <dd className="text-[15px] text-muted-foreground">{target ? <Kg value={formatKgValue(target)} /> : 'Sem meta'}</dd>
          </div>
        </dl>
      </section>

      <ReportCard id="peso-grafico" title="Evolução" aside={<span className="text-[13px] text-muted-foreground">{report.entries.length === 1 ? '1 pesagem' : `${report.entries.length} pesagens`}</span>}>
        {report.chart.length ? <WeightChart entries={report.chart} targetKg={target} /> : <p className="py-6 text-center text-muted-foreground">Nenhuma pesagem {periodPhrase(period)}.</p>}
      </ReportCard>

      {own && (
        <Button asChild variant="secondary" className="w-full">
          <Link to="/peso" state={from}>
            <Plus />
            Registrar peso
          </Link>
        </Button>
      )}
    </div>
  )
}
