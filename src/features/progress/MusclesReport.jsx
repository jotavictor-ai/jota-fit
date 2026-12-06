import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { BodyHeatPair, HeatLegend } from '@/components/BodyMap'
import { MUSCLE_LABELS } from '@/lib/catalog/muscles'
import { bucketOf, forgottenMuscles, heatLevels, muscleRanking, periodPhrase } from '@/lib/reports/training'
import { formatInt, formatSets } from './format'
import { CoverageNote } from './TrainingReport'
import { EmptyReport, ReportNote } from './parts'

const label = (muscle) => MUSCLE_LABELS[muscle] ?? muscle

function joinNames(names) {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`
}

// Aba Músculos: corpo frente/costas com o ouro proporcional às séries de cada músculo no período, a lista com
// % e barras e o aviso discreto de músculo que o programa trabalha e ficou sem série.
export function MusclesReport({ reports, training, program, period, own }) {
  const bucket = bucketOf(reports, period)
  const ranking = muscleRanking(bucket)
  const forgotten = forgottenMuscles(bucket, program)
  const max = ranking[0]?.sets ?? 0

  if (!bucket.sessions || !ranking.length) {
    return (
      <div className="space-y-4">
        <CoverageNote reports={reports} training={training} />
        <EmptyReport art="programa" title={`Nenhuma série ${periodPhrase(period)}`} action={
          own && <Button asChild variant="secondary"><Link to="/treino">Abrir meu treino</Link></Button>
        }>
          Quando um treino for concluído, o mapa mostra em ouro os músculos que mais trabalharam.
        </EmptyReport>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <CoverageNote reports={reports} training={training} />
      <section aria-label="Mapa muscular do período" className="jf-surface rounded-3xl px-5 pb-5 pt-6">
        <BodyHeatPair levels={heatLevels(bucket)} width={112} gap={20} />
        <HeatLegend className="mt-5 justify-center" />
        <p className="mt-2 text-center text-[14px] text-muted-foreground">
          <span className="jf-num text-[17px] text-foreground">{formatInt(bucket.sets)}</span> {bucket.sets === 1 ? 'série' : 'séries'} em{' '}
          <span className="jf-num text-[17px] text-foreground">{bucket.sessions}</span> {bucket.sessions === 1 ? 'treino' : 'treinos'} {periodPhrase(period)}
        </p>
      </section>

      {forgotten.length > 0 && (
        <ReportNote>
          Sem série direta {periodPhrase(period)}: {joinNames(forgotten.map(label))}. O programa trabalha {forgotten.length === 1 ? 'esse músculo' : 'esses músculos'}.
        </ReportNote>
      )}

      <section aria-labelledby="musculos-lista">
        <h3 id="musculos-lista" className="jf-display mb-3 mt-6 text-[1.5rem]">
          Por músculo
        </h3>
        <ol className="jf-surface divide-y divide-border/70 rounded-3xl">
          {ranking.map(({ muscle, sets, share }) => (
            <li key={muscle} className="px-5 py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-semibold">{label(muscle)}</span>
                <span className="shrink-0 text-[13px] text-muted-foreground">
                  <span className="jf-num text-[17px] text-foreground">{formatSets(sets)}</span> {sets === 1 ? 'série' : 'séries'} ·{' '}
                  <span className="jf-num text-[17px] text-foreground">{Math.round(share * 100)}%</span>
                </span>
              </div>
              <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className="h-full w-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${max ? sets / max : 0})` }} />
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-2 px-1 text-[13px] text-muted-foreground">Cada série conta 1 para o músculo principal do exercício e meia para os secundários; o % é a fatia de cada um no total.</p>
      </section>
    </div>
  )
}
