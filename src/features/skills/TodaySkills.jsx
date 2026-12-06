import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { LoadingLine } from '@/components/Feedback'
import { useToday } from '@/features/food/shared'
import { entryScore, formatAttempt, formatTarget, recentConquest } from '@/lib/skills/model'
import { relativeDay } from '@/lib/training/dates'
import { nextLabelFor } from './labels'
import { SkillNode } from './SkillNode'
import { SkillLevel } from './SkillLevel'

// Conquista dos últimos 7 dias: o ouro e o XP (ou a validação que falta).
function Recent({ recent, today, coachName }) {
  const { skill, entry, state } = recent
  const when = relativeDay(entry.achievedAt, today)
  return (
    <Link
      to={`/skills/${skill.id}`}
      className="flex min-h-[4.5rem] items-center gap-3 px-4 py-3 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
    >
      <SkillNode skill={skill} state={state} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug">Conquistou {skill.name}</span>
        <span className="block text-[13px] leading-snug text-primary">
          {state === 'aguardando' ? `${when.charAt(0).toUpperCase()}${when.slice(1)} · aguardando ${coachName || 'o personal'} validar` : `+${skill.xp} XP · ${when}`}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  )
}

function Next({ view }) {
  const skill = view.next
  const state = view.states.get(skill.id)
  const entry = view.progress.skills[skill.id]
  const score = entryScore(skill, entry)
  return (
    <Link
      to={`/skills/${skill.id}`}
      className="flex min-h-[5.5rem] items-center gap-3.5 px-4 py-3.5 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
    >
      <SkillNode skill={skill} state={state} score={score} size={56} next />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[17px] font-semibold leading-snug">{skill.name}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="jf-num text-[16px] leading-none text-foreground">{formatTarget(skill)}</span>
          <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-primary px-2.5 text-[12px] font-bold leading-none text-primary-foreground">{nextLabelFor(view)}</span>
        </span>
        <span className="mt-1 block text-[14px] leading-snug text-muted-foreground">
          {entry?.best ? `Melhor: ${formatAttempt(skill, entry.best)}` : 'Ainda sem tentativa'}
        </span>
        {entry?.best && (
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
            <span className="jf-progress-fill block h-full rounded-full bg-primary" style={{ transform: `scaleX(${score})` }} />
          </span>
        )}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  )
}

// Hoje: a próxima skill recomendada (com o quanto falta) e a conquista recente. Sem catálogo nem mapa (sem
// rede e sem cópia), o card sai: o treino do dia vem primeiro.
export function TodaySkills({ own }) {
  const today = useToday()
  const view = own.view
  if (own.error) return null
  const recent = view ? recentConquest(view.catalog, view.progress, view.states, today) : null
  return (
    <section aria-labelledby="hoje-skills" className="mb-8">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="hoje-skills" className="jf-display text-[1.75rem]">
          Skills
        </h2>
        <Link to="/skills" className="-my-3 inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Ver mapa
        </Link>
      </div>
      {!view ? (
        <LoadingLine>Carregando suas skills</LoadingLine>
      ) : (
        <div className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
          <SkillLevel summary={view.summary} coachName={view.context.coachName} className="px-5 py-4" />
          {recent && <Recent recent={recent} today={today} coachName={view.context.coachName} />}
          {view.next && <Next view={view} />}
        </div>
      )}
    </section>
  )
}
