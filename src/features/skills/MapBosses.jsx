import { Link } from 'react-router'
import { Crown } from 'lucide-react'
import { entryScore } from '@/lib/skills/model'
import { STATE_LABEL } from './labels'
import { SkillNode } from './SkillNode'

export function MapBosses({ view, tracks }) {
  const bosses = tracks.flatMap((track) => view.catalog.byTrack.get(track.id) ?? []).filter((skill) => skill.boss)
  if (!bosses.length) return null
  return (
    <section aria-label="Chefões" className="mt-5">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold">
        <Crown aria-hidden="true" className="size-[18px] text-primary" /> Chefões
      </h2>
      <ul className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2">
        {bosses.map((skill) => {
          const state = view.states.get(skill.id)
          return (
            <li key={skill.id}>
              <Link to={`/skills/${skill.id}`} className="jf-press flex h-full min-h-14 items-center gap-2 rounded-2xl border border-primary/25 bg-card px-3 py-2 hover:bg-card-raised">
                <SkillNode skill={skill} state={state} score={entryScore(skill, view.progress.skills[skill.id])} size={34} />
                <span className="min-w-0">
                  <span className="block font-semibold leading-tight">{skill.name}</span>
                  <span className="text-[13px] text-muted-foreground">{STATE_LABEL[state]}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
