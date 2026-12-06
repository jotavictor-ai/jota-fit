import { Link } from 'react-router'
import { Target, UtensilsCrossed } from 'lucide-react'
import { BarChart } from '@/components/BarChart'
import { ProgressRing } from '@/components/ProgressRing'
import { Button } from '@/components/ui/button'
import { formatGrams, formatKcal } from '@/lib/food/format'
import { goalOf } from '@/lib/food/totals'
import { TARGET_BAND, dietReport } from '@/lib/reports/nutrition'
import { periodPhrase } from '@/lib/reports/training'
import { formatDayMonth, formatWeekday } from '@/lib/training/dates'
import { plural } from '@/lib/utils'
import { shortDate } from './format'
import { EmptyReport, ReportCard, ReportNote, Stat } from './parts'

function Legend({ open }) {
  return (
    <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-sm bg-primary" />
        na meta (±10%)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-sm bg-secondary-foreground/40" />
        fora da meta
      </span>
      {open && (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2.5 rounded-sm border border-dashed border-primary/70 bg-primary/20" />
          hoje, em aberto
        </span>
      )}
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-0 w-4 border-t-[1.5px] border-dashed border-foreground/60" />
        meta do dia
      </span>
    </p>
  )
}

// Calorias por dia (Semana e Mês): ouro dentro da faixa de ±10% da meta do dia; cinza fora; ponto = sem
// registro. Geral: quantos dias na meta em cada semana.
function DietChart({ report, period, today }) {
  if (report.unit === 'semana') {
    const step = Math.max(1, Math.round(report.bars.length / 4))
    const bars = report.bars.map((bar, index) => ({
      key: bar.key,
      value: bar.value,
      tone: 'gold',
      label: (report.bars.length - 1 - index) % step === 0 ? shortDate(bar.start) : null,
      strong: bar.current,
    }))
    const total = report.bars.reduce((sum, bar) => sum + bar.value, 0)
    return (
      <ReportCard id="dieta-grafico" title="Dias na meta por semana" aside={<span className="text-[13px] text-muted-foreground">até 7 por semana</span>}>
        <BarChart bars={bars} max={7} label={`Dias na meta por semana, ${report.bars.length} semanas: ${report.bars.map((bar) => bar.value).join(', ')}.`} />
        <p className="mt-2 text-[12px] text-muted-foreground">
          {plural(total, 'dia na meta', 'dias na meta')} em {plural(report.bars.length, 'semana', 'semanas')}, de segunda a domingo.
        </p>
      </ReportCard>
    )
  }
  const monthly = period.id === 'mes'
  const bars = report.bars.map((bar) => {
    const day = Number(bar.date.slice(8, 10))
    return {
      key: bar.key,
      value: bar.value,
      tone: { in: 'gold', open: 'open', future: 'future' }[bar.state] ?? 'out',
      target: bar.goalKcal,
      label: monthly ? (day === 1 || day % 5 === 0 ? String(day) : null) : formatWeekday(bar.date),
      strong: bar.date === today,
    }
  })
  const logged = report.bars.filter((bar) => bar.value != null)
  const state = { in: ' na meta', open: ' até agora' }
  return (
    <ReportCard id="dieta-grafico" title="Calorias por dia">
      <BarChart
        bars={bars}
        band={TARGET_BAND}
        label={`Calorias por dia ${periodPhrase(period)}: ${logged.map((bar) => `${formatDayMonth(bar.date)} ${formatKcal(bar.value)} kcal${state[bar.state] ?? ''}`).join('; ') || 'nenhum dia com registro'}.`}
      />
      <Legend open={Boolean(report.open)} />
    </ReportCard>
  )
}

// Aba Dieta: médias de kcal e proteína dos dias com registro contra a meta, dias dentro da faixa e o gráfico.
export function DietReport({ nutrition, profile, period, today, own, alunoId }) {
  const goal = goalOf(profile)
  const report = dietReport(nutrition, period, today)
  const goalHref = alunoId ? `/comida/metas?aluno=${alunoId}` : '/comida/metas'

  if (!report.logged && !report.open) {
    return (
      <EmptyReport
        art="alimentacao"
        title={`Nenhum dia com comida registrada ${periodPhrase(period)}`}
        action={
          own && (
            <Button asChild variant="secondary">
              <Link to="/comida">
                <UtensilsCrossed />
                Lançar comida
              </Link>
            </Button>
          )
        }
      >
        A média e os dias na meta contam só os dias com comida lançada: dia sem registro não vira zero.
      </EmptyReport>
    )
  }

  const kcalDiff = goal && report.avgKcal != null ? Math.round(((report.avgKcal - goal.kcal) / goal.kcal) * 100) : null
  const missing = report.elapsed - report.logged
  const notes = [missing > 0 ? plural(missing, 'dia sem registro', 'dias sem registro') : null, report.open ? `hoje em aberto (${formatKcal(report.open.kcal)} kcal até agora)` : null].filter(Boolean)
  return (
    <div className="space-y-4">
      <section aria-label="Médias do período" className="jf-surface rounded-3xl p-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
          <Stat
            value={report.avgKcal == null ? '–' : formatKcal(report.avgKcal)}
            unit={report.avgKcal == null ? '' : 'kcal'}
            label={
              <>
                média por dia
                {goal && (
                  <span className="block">
                    meta {formatKcal(goal.kcal)}
                    {kcalDiff ? ` · ${kcalDiff > 0 ? '+' : '−'}${Math.abs(kcalDiff)}%` : ''}
                  </span>
                )}
              </>
            }
          />
          <Stat
            value={report.avgProteinG == null ? '–' : formatGrams(report.avgProteinG)}
            unit={report.avgProteinG == null ? '' : 'g'}
            label={
              <>
                proteína por dia
                {goal?.proteinG ? <span className="block">meta {formatGrams(goal.proteinG)} g</span> : null}
              </>
            }
          />
        </dl>
        <div className="mt-5 flex items-center gap-4 border-t border-border/70 pt-4">
          <ProgressRing value={report.logged ? report.inTarget / report.logged : 0} size={60} stroke={6} label={`${report.inTarget} de ${report.logged} dias na meta`}>
            <span className="jf-num text-[19px] leading-none">{report.inTarget}</span>
          </ProgressRing>
          <p className="min-w-0 text-[15px]">
            <span className="font-semibold">
              {report.inTarget} de {plural(report.logged, 'dia', 'dias')} na meta
            </span>
            <span className="mt-0.5 block text-[13px] text-muted-foreground">Faixa de ±10% das calorias do dia</span>
            {notes.length > 0 && <span className="block text-[13px] text-muted-foreground">{notes.join(' · ')}</span>}
          </p>
        </div>
      </section>

      {!goal && !report.withGoal && (
        <ReportNote>
          Sem meta de calorias, nenhum dia conta como &quot;na meta&quot;.{' '}
          <Link to={goalHref} className="font-semibold text-primary underline-offset-4 hover:underline">
            Definir meta
          </Link>
        </ReportNote>
      )}

      <DietChart report={report} period={period} today={today} />

      {goal && (
        <Button asChild variant="secondary" className="w-full">
          <Link to={goalHref}>
            <Target />
            {own ? 'Metas' : 'Ajustar meta'}
          </Link>
        </Button>
      )}
    </div>
  )
}
