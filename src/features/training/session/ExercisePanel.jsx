import { ArrowRightLeft, ArrowUpRight, ExternalLink, PlayCircle, Route, SkipForward } from 'lucide-react'
import { MuscleThumb } from '@/components/BodyMap'
import { Sparkline } from '@/components/Sparkline'
import { Button } from '@/components/ui/button'
import { formatKg, formatScheme, formatSeconds, groupLabel } from '@/lib/program/model'
import { shortDay } from '@/lib/training/dates'
import { formatDelta, formatSet, headline } from '@/lib/training/format'
import { topSet } from '@/lib/training/metrics'
import { loadProgression } from '@/lib/training/progression'
import { swappedName } from '@/lib/training/session'
import { lastProgress } from '@/lib/training/stats'
import { cn } from '@/lib/utils'
import { BlockBadge, Scheme } from '../display'

const HISTORY_KEY = { duration: 'topDurationSec', distance: 'topDistanceM', reps: 'topReps' }

export function EvolutionBadge({ progress, className }) {
  if (!progress) return null
  const tone =
    progress.delta > 0 ? 'bg-accent/[0.14] text-accent' : progress.delta < 0 ? 'bg-secondary text-muted-foreground' : 'bg-secondary text-secondary-foreground'
  const text = progress.delta === 0 ? 'igual à anterior' : formatDelta(progress.delta, progress.key)
  return (
    <span className={cn('inline-flex h-7 items-center rounded-full px-2.5 text-[13px] font-semibold', tone, className)}>
      {text}
      <span className="sr-only"> em relação à vez anterior</span>
    </span>
  )
}

// Padrão Fitfolio: o número gigante da última vez, o selo de evolução e as últimas 8 em mini-gráfico.
// `stats`: resumo do exercício; null = nunca fez; undefined = carregando ou sem como saber agora.
export function LastTime({ stats, status, tracking, today, exercise }) {
  const last = stats?.last
  if (stats === undefined) {
    return (
      <section aria-label="Última vez" className="jf-surface rounded-3xl px-5 py-4">
        <p className="text-[15px] text-muted-foreground">
          {status === 'error' ? 'Sem internet para buscar a última vez deste exercício. As séries vêm da meta.' : 'Buscando a última vez…'}
        </p>
      </section>
    )
  }
  if (!last) {
    return (
      <section aria-label="Última vez" className="jf-surface rounded-3xl px-5 py-4">
        <p className="font-semibold">Primeira vez neste exercício</p>
        <p className="mt-1 text-sm text-muted-foreground">As séries vêm da meta do programa. Depois de hoje, a última carga feita aparece aqui.</p>
      </section>
    )
  }
  const top = topSet(last.sets)
  const big = headline(top, tracking)
  const progress = lastProgress(stats, tracking)
  const progression = loadProgression({ target: exercise?.target, lastSets: last.sets, tracking, block: exercise?.block })
  const key = HISTORY_KEY[tracking] ?? (top?.weightKg > 0 ? 'topWeightKg' : 'topReps')
  const values = (stats.history ?? [])
    .slice(-8)
    .map((entry) => entry[key])
    .filter((value) => typeof value === 'number')
  return (
    <section aria-label="Última vez" className="jf-surface rounded-3xl py-4 pl-5 pr-4">
      <div className="flex items-end justify-between gap-3">
        {big && (
          <p className="flex items-baseline gap-1.5">
            <span className="jf-num text-[3.5rem] leading-[0.85]">{big.value}</span>
            {big.unit && <span className="text-lg text-muted-foreground">{big.unit}</span>}
          </p>
        )}
        <Sparkline values={values} width={112} height={40} label={`Últimas ${values.length} vezes`} />
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-3">
        <p className="min-w-0 text-[13px] text-muted-foreground">
          última vez{top ? ` · ${formatSet(top, tracking)}` : ''} · {shortDay(last.date, today)}
        </p>
        <EvolutionBadge progress={progress} className="shrink-0" />
      </div>
      {progression && (
        <div role="status" aria-label="Sugestão para subir a carga" className="mt-4 border-t border-primary/30 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-primary px-2.5 text-[12px] font-bold text-primary-foreground">
              <ArrowUpRight className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
              Sobe a carga
            </span>
            <span className="jf-num text-[1.25rem] leading-none text-primary">
              {formatKg(progression.lastWeightKg)} → {formatKg(progression.nextWeightKg)}
            </span>
          </div>
          <p className="mt-1.5 text-[13px] leading-snug text-secondary-foreground">
            Bateu {progression.repMax} reps em todas as séries na última vez. Sugestão de {formatKg(progression.nextWeightKg)} (+{formatKg(progression.stepKg)}) já preenchida; toque na série para ajustar.
          </p>
        </div>
      )}
      {exercise?.target && top && (
        <div aria-label="Escadinha do treino" className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-border/70 pt-4">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Última vez</p>
            <p className="mt-1 text-sm font-semibold">{last.sets.filter((set) => set.type !== 'warmup').length} séries</p>
            <p className="text-sm text-secondary-foreground">{formatSet(top, tracking)}</p>
          </div>
          <span aria-hidden="true" className="text-lg text-primary">→</span>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Meta de hoje</p>
            <p className="mt-1 text-sm font-semibold text-primary">{formatScheme({ ...exercise.target, ex: exercise.ex })}</p>
          </div>
        </div>
      )}
    </section>
  )
}

// Cabeçalho do exercício atual: mapa muscular, nome, meta do personal, bi-set, observação e ações.
// `towards`: a skill em progresso que este exercício treina (selo discreto "Treina para Front lever", sem artigo:
// os nomes das skills misturam masculino, feminino e inglês).
export function ExerciseHeader({ exercise, block = null, groupInfo, note, video, canChange, onSwap, onSkip, towards = null }) {
  const { ex, target } = exercise
  return (
    <>
      <header className="flex gap-4">
        <MuscleThumb view={ex.view} focus={ex.focus} primary={ex.primary} secondary={ex.secondary} size={76} className="rounded-2xl" />
        <div className="min-w-0 flex-1 pt-0.5">
          <h1 className="jf-display text-[1.875rem] leading-[0.98] [overflow-wrap:anywhere]">{ex.name}</h1>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[14px] text-muted-foreground">
            <Scheme item={{ ex, ...target }} />
            {target.restSec > 0 && <span className="whitespace-nowrap">· descanso {formatSeconds(target.restSec)}</span>}
          </p>
          {block && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
              <BlockBadge meta={block}>{block.label}</BlockBadge>
              <span className="min-w-0">{block.description}</span>
            </p>
          )}
          {groupInfo && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
              <span className="inline-flex h-6 items-center rounded-full px-2 text-[11px] font-bold tracking-[0.08em] text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.45)]">
                {groupLabel(groupInfo.size)}
              </span>
              <span className="min-w-0">com {groupInfo.others.join(' e ')}</span>
            </p>
          )}
          {swappedName(exercise) && <p className="mt-1.5 text-[13px] text-muted-foreground">No lugar de {swappedName(exercise)}</p>}
          {towards && (
            <p className="mt-2 inline-flex h-7 max-w-full items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.4)]">
              <Route className="size-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span className="truncate">Treina para {towards.name}</span>
            </p>
          )}
        </div>
      </header>
      {note && <p className="jf-surface mt-4 rounded-2xl px-4 py-3 text-[15px] leading-relaxed text-secondary-foreground">{note}</p>}
      {(canChange || video) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canChange && (
            <Button variant="secondary" className="h-12 px-4" onClick={onSwap}>
              <ArrowRightLeft />
              Trocar
            </Button>
          )}
          {canChange && (
            <Button variant="secondary" className="h-12 px-4" onClick={onSkip}>
              <SkipForward />
              Pular
            </Button>
          )}
          {video && (
            <Button asChild variant="secondary" className="h-12 px-4">
              <a href={video} target="_blank" rel="noopener noreferrer">
                <PlayCircle />
                Ver vídeo
                <ExternalLink className="opacity-60" />
                <span className="sr-only">(abre fora do app)</span>
              </a>
            </Button>
          )}
        </div>
      )}
    </>
  )
}
