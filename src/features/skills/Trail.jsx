import { Fragment } from 'react'
import { Link } from 'react-router'
import { Check, Clock3, Lock } from 'lucide-react'
import { entryScore, formatTarget } from '@/lib/skills/model'
import { TRAIL, labelLeft, segmentPath, segmentTone, trailHeight, trailPoints } from '@/lib/skills/trail'
import { cn } from '@/lib/utils'
import { stateText } from './labels'
import { SkillNode } from './SkillNode'
import { Unbroken } from './Unbroken'

const TONE_STROKE = { done: 'hsl(var(--primary))', next: 'hsl(var(--primary) / 0.85)' }

function TrailStop({ skill, point, view, linkFor, highlight, nextId, nextLabel, coachName }) {
  const state = view.states.get(skill.id)
  const entry = view.progress.skills[skill.id]
  const isNext = nextId === skill.id
  const text = stateText({ skill, state, entry, view, coachName })
  const settle = highlight?.conquered === skill.id
  const unlockIndex = highlight?.unlocked?.indexOf(skill.id) ?? -1
  const delay = { '--jf-delay': `${360 + unlockIndex * 120}ms` }
  return (
    <li id={`skill-${skill.id}`} className="absolute inset-x-0 scroll-my-40" style={{ top: point.y - TRAIL.node / 2, height: TRAIL.node }}>
      <Link
        to={linkFor(skill)}
        aria-label={`${skill.name}, ${formatTarget(skill)}. ${isNext ? `${nextLabel}. ` : ''}${text}`}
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
          <span className={cn('line-clamp-2 text-[17px] font-semibold leading-tight', state === 'bloqueada' ? 'text-secondary-foreground/80' : 'text-foreground')}>
            <Unbroken text={skill.name} />
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn('jf-num text-[16px] leading-none', state === 'bloqueada' ? 'text-muted-foreground' : 'text-secondary-foreground')}>{formatTarget(skill)}</span>
            {isNext && <span className="inline-flex h-6 items-center rounded-full bg-primary px-2.5 text-[12px] font-bold leading-none text-primary-foreground">{nextLabel}</span>}
          </span>
          {!(isNext && state === 'disponivel') && (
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
    </li>
  )
}

// Caminho de uma trilha (como trilha de jogo): um nó por linha na ordem pedagógica, o trecho entre duas
// conquistadas em ouro e o trecho até a próxima aberta pontilhado. `linkFor(skill)` diz para onde cada nó leva.
export function Trail({ view, track, linkFor, highlight = null, coachName = null, nextLabel = 'Próxima' }) {
  const skills = view.catalog.byTrack.get(track.id) ?? []
  const points = trailPoints(skills.length)
  const height = trailHeight(skills.length)
  const nextId = view.next?.track === track.id ? view.next.id : null
  return (
    <div className="relative -mx-1" style={{ height }}>
      <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0" width={labelLeft()} height={height}>
        {points.slice(1).map((point, index) => (
          <path key={`road-${index}`} d={segmentPath(points[index], point)} fill="none" stroke="hsl(var(--secondary))" strokeWidth="7" strokeLinecap="round" />
        ))}
        {points.slice(1).map((point, index) => {
          const tone = segmentTone(view.states.get(skills[index].id), view.states.get(skills[index + 1].id))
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
      <ol aria-label={`${track.name}: ${skills.length} skills, da mais fácil para a mais difícil`} className="relative h-full">
        {skills.map((skill, index) => (
          <TrailStop
            key={skill.id}
            skill={skill}
            point={points[index]}
            view={view}
            linkFor={linkFor}
            highlight={highlight}
            nextId={nextId}
            nextLabel={nextLabel}
            coachName={coachName}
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
    <div aria-hidden="true" className={cn('flex items-center', className)}>
      {skills.map((skill, index) => {
        const state = states.get(skill.id)
        const previous = index > 0 ? states.get(skills[index - 1].id) : null
        const tone = previous ? segmentTone(previous, state) : null
        return (
          <Fragment key={skill.id}>
            {index > 0 && <span className={cn('h-[2px] min-w-1 flex-1 rounded-full', tone === 'done' ? 'bg-primary' : tone === 'next' ? 'bg-primary/45' : 'bg-white/[0.08]')} />}
            <MiniDot state={state} next={skill.id === nextId} />
          </Fragment>
        )
      })}
    </div>
  )
}

function MiniDot({ state, next }) {
  if (state === 'bloqueada') return <span className="size-2 shrink-0 rounded-full bg-white/[0.16]" />
  return (
    <span
      className={cn(
        'grid size-3.5 shrink-0 place-items-center rounded-full',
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
