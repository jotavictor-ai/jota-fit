import { Fragment } from 'react'
import { Link } from 'react-router'
import { Check, Clock3, CornerDownRight, Lock } from 'lucide-react'
import { entryScore, formatTarget } from '@/lib/skills/model'
import { trailBranches } from '@/lib/skills/groups'
import { TRAIL, labelLeft, segmentPath, segmentTone, trailHeight, trailPoints } from '@/lib/skills/trail'
import { cn } from '@/lib/utils'
import { STATE_LABEL, stateText } from './labels'
import { SkillNode } from './SkillNode'
import { Unbroken } from './Unbroken'

const TONE_STROKE = { done: 'hsl(var(--primary))', next: 'hsl(var(--primary) / 0.85)' }
const BRANCH_HEIGHT = 78

function TrailStop({ skill, variants, point, view, linkFor, highlight, nextId, nextLabel, coachName, isPlacementStart = false }) {
  const state = view.states?.get(skill.id)
  const entry = view.progress?.skills[skill.id]
  const isNext = nextId === skill.id
  const badges = [skill.boss && 'Chefão', skill.entry && 'Comece aqui', skill.foundation && 'Fundamento'].filter(Boolean)
  const text = state && stateText({ skill, state, entry, view, coachName })
  const settle = highlight?.conquered === skill.id
  const unlockIndex = highlight?.unlocked?.indexOf(skill.id) ?? -1
  const delay = { '--jf-delay': `${360 + unlockIndex * 120}ms` }
  return (
    <li id={`skill-${skill.id}`} className="absolute inset-x-0 scroll-my-40" style={{ top: point.y - TRAIL.node / 2, height: TRAIL.node }}>
      <Link
        to={linkFor(skill)}
        aria-label={[`${skill.name}, ${formatTarget(skill)}`, ...badges, isPlacementStart && 'Seu degrau pelo teste', isNext && nextLabel, text].filter(Boolean).join('. ')}
        className="group absolute -inset-y-3 inset-x-0 rounded-[1.75rem] transition-colors duration-150 ease-out focus-visible:-outline-offset-2 [@media(hover:hover)]:hover:bg-white/[0.025]"
      >
        <span className="absolute top-3" style={{ left: point.x - TRAIL.node / 2 }}>
          <SkillNode
            skill={skill}
            state={state}
            score={entryScore(skill, entry)}
            next={isNext}
            className={cn(settle && 'jf-node-settle', unlockIndex >= 0 && 'jf-node-unlock')}
            style={unlockIndex >= 0 ? delay : undefined}
          />
          {unlockIndex >= 0 && (
            <span aria-hidden="true" className="jf-lock-out absolute inset-0 grid place-items-center rounded-full bg-[hsl(240_5%_10%)]" style={delay}>
              <Lock className="size-5 text-muted-foreground/70" strokeWidth={2} />
            </span>
          )}
        </span>
        <span aria-hidden="true" className="absolute inset-y-0 right-1 flex min-w-0 flex-col justify-center" style={{ left: labelLeft() }}>
          {badges.length > 0 && (
            <span className="mb-1 flex flex-wrap gap-1">
              {badges.map((badge) => <span key={badge} className="rounded-full bg-primary/[0.14] px-2 py-0.5 text-xs font-semibold text-primary">{badge}</span>)}
            </span>
          )}
          <span className={cn('line-clamp-2 shrink-0 text-[17px] font-semibold leading-tight', state === 'bloqueada' ? 'text-secondary-foreground/80' : 'text-foreground')}>
            <Unbroken text={skill.name} />
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn('jf-num text-[16px] leading-none', state === 'bloqueada' ? 'text-muted-foreground' : 'text-secondary-foreground')}>{formatTarget(skill)}</span>
            {isNext && !badges.includes(nextLabel) && <span className="inline-flex h-6 items-center rounded-full bg-primary px-2.5 text-[12px] font-bold leading-none text-primary-foreground">{nextLabel}</span>}
            {isPlacementStart && <span className="inline-flex h-5 items-center rounded-full bg-primary/[0.14] px-2 text-[12px] font-semibold leading-none text-primary">Seu degrau pelo teste</span>}
          </span>
          {text && !(isNext && state === 'disponivel') && (
            <span
              className={cn(
                'mt-1.5 flex min-w-0 items-center gap-1.5 text-[13px] leading-tight',
                state === 'conquistada' || state === 'aguardando' ? 'text-primary' : state === 'em_progresso' ? 'text-secondary-foreground' : 'text-muted-foreground',
              )}
            >
              {state === 'conquistada' && <Check className="size-3.5 shrink-0" strokeWidth={2.6} />}
              {state === 'aguardando' && <Clock3 className="size-3.5 shrink-0" strokeWidth={2.4} />}
              {state === 'bloqueada' && <Lock className="size-3.5 shrink-0" strokeWidth={2.2} />}
              <span className="line-clamp-2">
                <Unbroken text={text} />
              </span>
            </span>
          )}
        </span>
      </Link>
      {variants.length > 0 && (
        <ul aria-label={`Variantes de ${skill.name}`} className="absolute inset-x-0 top-full mt-5">
          {variants.map((variant) => (
            <li id={`skill-${variant.id}`} key={variant.id} className="flex items-center pl-8" style={{ height: BRANCH_HEIGHT }}>
              <CornerDownRight aria-hidden="true" className="mr-2 size-5 shrink-0 text-muted-foreground" />
              <Link to={linkFor(variant)} className="jf-press flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl bg-card px-3 py-2">
                <SkillNode skill={variant} state={view.states?.get(variant.id)} score={entryScore(variant, view.progress?.skills[variant.id])} size={36} />
                <span className="min-w-0">
                  <span className="block text-[13px] text-muted-foreground">Variante opcional</span>
                  <span className="block font-semibold leading-tight">{variant.name}</span>
                  <span className="sr-only">{STATE_LABEL[view.states?.get(variant.id)]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

// Caminho de uma trilha (como trilha de jogo): um nó por linha na ordem pedagógica, o trecho entre duas
// conquistadas em ouro e o trecho até a próxima aberta pontilhado. `linkFor(skill)` diz para onde cada nó leva.
export function Trail({ view, track, linkFor, highlight = null, coachName = null, nextLabel = 'Próxima', placementStarts = null }) {
  const branches = trailBranches(view.catalog.byTrack.get(track.id) ?? [])
  const skills = branches.map(({ skill }) => skill)
  let extraHeight = 0
  const points = []
  for (const [index, point] of trailPoints(skills.length).entries()) {
    points.push({ ...point, y: point.y + extraHeight })
    extraHeight += BRANCH_HEIGHT * branches[index].variants.length
  }
  const height = trailHeight(skills.length) + extraHeight + (branches.at(-1)?.variants.length ? 20 : 0)
  const nextId = view.next?.track === track.id ? view.next.id : null
  return (
    <div className="relative -mx-1" style={{ height }}>
      <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0" width={labelLeft()} height={height}>
        {points.slice(1).map((point, index) => (
          <path key={`road-${index}`} d={segmentPath(points[index], point)} fill="none" stroke="hsl(var(--secondary))" strokeWidth="7" strokeLinecap="round" />
        ))}
        {points.slice(1).map((point, index) => {
          const tone = segmentTone(view.states?.get(skills[index].id), view.states?.get(skills[index + 1].id))
          if (tone === 'idle') return null
          const fresh = highlight && (highlight.conquered === skills[index].id || highlight.conquered === skills[index + 1].id)
          return (
            <path
              key={`tone-${index}`}
              d={segmentPath(points[index], point)}
              fill="none"
              stroke={TONE_STROKE[tone]}
              strokeWidth={tone === 'done' ? 4 : 4.5}
              strokeLinecap="round"
              strokeDasharray={tone === 'next' ? '0.1 10' : undefined}
              className={fresh ? 'jf-trail-fade' : undefined}
              style={fresh ? { '--jf-delay': '200ms' } : undefined}
            />
          )
        })}
      </svg>
      <ol aria-label={`${track.name}, ${skills.length} skills em sequência`} className="relative h-full">
        {skills.map((skill, index) => (
          <TrailStop
            key={skill.id}
            skill={skill}
            variants={branches[index].variants}
            point={points[index]}
            view={view}
            linkFor={linkFor}
            highlight={highlight}
            nextId={nextId}
            nextLabel={nextLabel}
            coachName={coachName}
            isPlacementStart={placementStarts?.has(skill.id) ?? false}
          />
        ))}
      </ol>
    </div>
  )
}

// A trilha em miniatura (visão "Todas"): um ponto por skill, ligados; conquistada em ouro cheio, aberta com
// contorno ouro, bloqueada como ponto pequeno.
export function MiniTrail({ skills, states, nextId, className }) {
  return (
    <div aria-hidden="true" className={cn('flex min-w-0 items-center', className)}>
      {skills.filter((skill) => !skill.variantOf).map((skill, index, main) => {
        const state = states?.get(skill.id)
        const previous = index > 0 ? states?.get(main[index - 1].id) : null
        const tone = previous ? segmentTone(previous, state) : null
        return (
          <Fragment key={skill.id}>
            {index > 0 && <span className={cn('h-[2px] min-w-0 flex-1 rounded-full', tone === 'done' ? 'bg-primary' : tone === 'next' ? 'bg-primary/45' : 'bg-border')} />}
            <MiniDot state={state} next={skill.id === nextId} />
          </Fragment>
        )
      })}
    </div>
  )
}

function MiniDot({ state, next }) {
  if (!state || state === 'bloqueada') return <span className="aspect-square w-2 max-w-[2.2%] shrink-0 rounded-full bg-muted-foreground/40" />
  return (
    <span
      className={cn(
        'grid aspect-square w-3.5 max-w-[2.6%] shrink-0 place-items-center rounded-full',
        state === 'conquistada' && 'bg-primary',
        state === 'aguardando' && 'bg-primary/25 shadow-[inset_0_0_0_2px_hsl(var(--primary))]',
        (state === 'disponivel' || state === 'em_progresso') && 'shadow-[inset_0_0_0_2px_hsl(var(--primary))]',
        next && 'outline outline-2 outline-offset-2 outline-primary/60',
      )}
    >
      {state === 'em_progresso' && <span className="size-1.5 rounded-full bg-primary" />}
    </span>
  )
}
