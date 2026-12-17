import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { BodyPair, MuscleThumb } from '@/components/BodyMap'
import { BLOCK_META, TRAINING_BLOCKS, hasBlocks } from '@/lib/program/blocks'
import { daySummary, groupLabel, groupPosition, groupSize, schemeParts } from '@/lib/program/model'
import { cn } from '@/lib/utils'

// "4 × 8–10" em fonte display + "· 60 kg" ao lado.
export function Scheme({ item, className }) {
  const { main, load } = schemeParts(item)
  return (
    <span className={cn('inline-flex flex-wrap items-baseline gap-x-1.5', className)}>
      <span className="jf-num text-[17px] leading-none text-foreground">{main}</span>
      {load && (
        <>
          <span aria-hidden="true">·</span>
          <span>{load}</span>
        </>
      )}
    </span>
  )
}

export function GroupBadge({ size }) {
  return (
    <span className="inline-flex h-6 items-center rounded-full px-2 text-[11px] font-bold tracking-[0.08em] text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.45)]">
      {groupLabel(size)}
    </span>
  )
}

export function BlockBadge({ meta, children, className }) {
  const text = children ?? meta?.badge
  if (!text) return null
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11px] font-semibold tracking-[0.03em]',
        meta?.tone === 'calisthenics'
          ? 'bg-primary/[0.13] text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.28)]'
          : 'bg-secondary text-secondary-foreground',
        className,
      )}
    >
      {text}
    </span>
  )
}

export function BlockCardHeader({ group, headingId, as: Heading = 'h2' }) {
  return (
    <header className="border-b border-border/70 px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <Heading id={headingId} className="jf-display text-[1.5rem] leading-none">
          {group.label}
        </Heading>
        <BlockBadge meta={group} />
      </div>
      <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{group.description}</p>
    </header>
  )
}

// "6 exercícios · 18 séries · ~55 min", números em fonte display. Cada parte fica inteira se quebrar.
export function DayStatsLine({ summary, className }) {
  if (summary.exercises === 0) return <p className={cn('text-sm text-muted-foreground', className)}>Nenhum exercício ainda</p>
  const parts = [
    [summary.exercises, summary.exercises === 1 ? 'exercício' : 'exercícios'],
    [summary.sets, summary.sets === 1 ? 'série' : 'séries'],
    [`~${summary.minutes}`, 'min'],
  ]
  return (
    <p className={cn('flex flex-wrap gap-x-1 text-[13px] leading-5 text-muted-foreground', className)}>
      {parts.map(([value, label], index) => (
        <span key={label} className="whitespace-nowrap">
          {index > 0 && <span aria-hidden="true">· </span>}
          <span className="jf-num text-[15px] text-foreground">{value}</span> {label}
        </span>
      ))}
    </p>
  )
}

// Card de um dia na semana: corpo frente/costas pintado pelos músculos do dia.
export function DayCard({ day, to, className }) {
  const summary = daySummary(day)
  const blocked = hasBlocks(day?.items)
  return (
    <Link
      to={to}
      className={cn(
        'jf-surface jf-press flex min-w-0 items-center gap-3 rounded-3xl py-4 pl-4 pr-3 hover:bg-card-raised focus-visible:outline-offset-2',
        className,
      )}
    >
      <BodyPair primary={summary.primary} secondary={summary.secondary} width={30} gap={3} />
      <div className="min-w-0 flex-1">
        <h3 className="jf-display text-[1.875rem] leading-none">{day.name}</h3>
        {day.focus && <p className="mt-1.5 truncate text-[15px] text-secondary-foreground">{day.focus}</p>}
        <DayStatsLine summary={summary} className="mt-2" />
        {blocked && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-muted-foreground">
            {TRAINING_BLOCKS.map((id, index) => {
              const meta = BLOCK_META[id]
              return (
                <span key={id} className="inline-flex items-center gap-1.5">
                  {index > 0 && <span aria-hidden="true">·</span>}
                  <span className={meta.tone === 'calisthenics' ? 'font-medium text-primary/90' : 'text-secondary-foreground'}>
                    {meta.label}
                  </span>
                </span>
              )
            })}
          </p>
        )}
      </div>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  )
}

// Topo do dia: corpo inteiro + números grandes com o rótulo embaixo.
export function DayHero({ day }) {
  const summary = daySummary(day)
  const stats = [
    { value: summary.sets, label: summary.sets === 1 ? 'série' : 'séries' },
    { value: `~${summary.minutes}`, label: 'minutos' },
    { value: summary.exercises, label: summary.exercises === 1 ? 'exercício' : 'exercícios' },
    { value: summary.primary.length, label: summary.primary.length === 1 ? 'músculo' : 'músculos' },
  ]
  return (
    <section aria-label="Resumo do dia" className="jf-surface flex items-center gap-4 rounded-3xl p-4">
      <BodyPair primary={summary.primary} secondary={summary.secondary} width={58} gap={4} />
      <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-4">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse">
            <dt className="mt-1 text-[13px] text-muted-foreground">{stat.label}</dt>
            <dd className="jf-num text-[2rem] leading-none text-foreground">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

// Linha da lista do dia: thumb do músculo, nome, esquema, selo e linha ouro do bi-set, observação
// e, discreto, o que foi feito da última vez ("última: 40 kg × 10").
export function ExerciseItemRow({ items, index, to, last, hint = null }) {
  const item = items[index]
  const position = groupPosition(items, index)
  const size = position ? groupSize(items, index) : 1
  return (
    <li className="relative">
      {position && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute left-[7px] w-[3px] rounded-full bg-primary',
            position === 'start' && 'bottom-0 top-1/2',
            position === 'middle' && 'inset-y-0',
            position === 'end' && 'bottom-1/2 top-0',
          )}
        />
      )}
      <Link
        to={to}
        className="flex min-h-[5.5rem] items-center gap-3 py-3 pl-4 pr-3 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
      >
        <MuscleThumb view={item.ex.view} focus={item.ex.focus} primary={item.ex.primary} secondary={item.ex.secondary} size={60} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug [overflow-wrap:anywhere]">{item.ex.name}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-muted-foreground">
            <Scheme item={item} />
            {position === 'start' && <GroupBadge size={size} />}
            {(position === 'middle' || position === 'end') && <span className="sr-only">, junto com o exercício anterior</span>}
          </div>
          {hint && <p className="mt-1 text-[13px] font-semibold text-primary">{hint}</p>}
          {item.note && <p className="mt-1 truncate text-[13px] text-muted-foreground">{item.note}</p>}
          {last && (
            <p className="mt-1 text-[13px] text-muted-foreground">
              última: <span className="text-secondary-foreground">{last}</span>
            </p>
          )}
        </div>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  )
}
