import { Link } from 'react-router'
import { BarChart } from '@/components/BarChart'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { LineChart } from '@/components/LineChart'
import { ProgressRing } from '@/components/ProgressRing'
import { Button } from '@/components/ui/button'
import { EmptyReport, ReportCard, Stat } from '@/features/progress/parts'
import { errorMessage } from '@/lib/errors'
import { conquestTimeline, conquestsByMonth, xpSeries } from '@/lib/skills/model'
import { formatDayMonth, formatMonth } from '@/lib/training/dates'
import { useOwnSkills } from './queries'
import { SkillNode } from './SkillNode'

const MONTH_LETTER = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'short' })
const shortMonth = (month) => MONTH_LETTER.format(new Date(`${month}-15T12:00:00Z`)).replace('.', '')

// Aba Skills do Progresso (a pessoa, ou o personal vendo o aluno): nível, conquistas por mês e o XP ao longo do
// tempo. Só contam as conquistas que valem (validadas, ou da pessoa sem personal); as que esperam validação
// aparecem à parte.
export function SkillsReport({ view, today, own = true }) {
  const { summary } = view
  const timeline = conquestTimeline(view.catalog, view.progress, view.states)
  const months = conquestsByMonth(timeline, today, 6)
  const series = xpSeries(timeline)
  const recent = [...timeline].reverse().slice(0, 6)

  if (!timeline.length && !summary.pending) {
    return (
      <EmptyReport
        title="Nenhuma skill conquistada ainda"
        action={
          own && (
            <Button asChild>
              <Link to="/skills">Abrir o mapa</Link>
            </Button>
          )
        }
      >
        {own ? 'Cada conquista entra aqui, com o mês e o XP. A primeira está no mapa.' : 'As conquistas aparecem aqui quando entrarem no mapa.'}
      </EmptyReport>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      <ReportCard id="skills-nivel" title="Nível">
        <div className="flex items-center gap-4">
          <ProgressRing value={summary.ratio} size={64} stroke={5} label={`Nível ${summary.level}: ${summary.inLevel} de ${summary.needed} XP para o próximo`}>
            <span className="jf-num text-[1.625rem] leading-none">{summary.level}</span>
          </ProgressRing>
          <dl className="grid flex-1 grid-cols-2 gap-3">
            <Stat value={summary.xp} label="XP" />
            <Stat value={summary.conquered} unit={`/${summary.total}`} label="conquistadas" />
          </dl>
        </div>
        {summary.pending > 0 && (
          <p className="mt-4 text-[14px] text-primary">
            {summary.pending} {summary.pending === 1 ? 'conquista espera' : 'conquistas esperam'} validação (+{summary.pendingXp} XP).
          </p>
        )}
      </ReportCard>

      <ReportCard id="skills-mes" title="Conquistas por mês" aside={<span className="text-[13px] text-muted-foreground">últimos 6 meses</span>}>
        <BarChart
          label={`Conquistas por mês: ${months.map((item) => `${formatMonth(item.month)}, ${item.count}`).join('; ')}`}
          bars={months.map((item) => ({ key: item.month, value: item.count, label: shortMonth(item.month), strong: item.month === today.slice(0, 7) }))}
          height={140}
        />
      </ReportCard>

      {series.length > 0 && (
        <ReportCard id="skills-xp" title="XP ao longo do tempo" aside={<span className="jf-num text-[17px] text-foreground">{summary.xp} XP</span>}>
          <LineChart points={series} format={(value) => `${value} XP`} label={`XP acumulado: ${series.map((point) => `${formatDayMonth(point.date)}, ${point.value}`).join('; ')}`} />
        </ReportCard>
      )}

      {recent.length > 0 && (
        <ReportCard id="skills-ultimas" title="Últimas conquistas">
          <ul className="-mx-1 divide-y divide-border/70">
            {recent.map((item) => (
              <li key={item.skill.id} className="flex items-center gap-3 px-1 py-2.5">
                <SkillNode skill={item.skill} state="conquistada" size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{item.skill.name}</span>
                  <span className="block text-[13px] text-muted-foreground">{formatDayMonth(item.date)}</span>
                </span>
                <span className="jf-num shrink-0 text-[17px] text-primary">+{item.xp}</span>
              </li>
            ))}
          </ul>
        </ReportCard>
      )}
    </div>
  )
}

// A aba Skills em /progresso: o mapa da própria pessoa (catálogo, documento e vínculos), do cache primeiro.
export function OwnSkillsReport({ today }) {
  const own = useOwnSkills()
  if (own.error) return <ErrorBlock message={errorMessage(own.error)} onRetry={own.refetch} />
  if (!own.view) return <LoadingLine>Carregando as skills</LoadingLine>
  return <SkillsReport view={own.view} today={today} />
}
