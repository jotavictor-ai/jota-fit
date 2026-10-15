import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronRight, Trophy, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { currentMilestone, dismissMilestone, readDismissed } from '@/lib/reports/milestones'
import { formatDayMonth } from '@/lib/training/dates'
import { firstName } from '@/lib/utils'

function copy(milestone, coach) {
  if (milestone.kind === 'program') {
    return {
      title: `Programa completo ${milestone.cycles} vezes`,
      data: (
        <>
          <span className="jf-num text-[17px] text-foreground">{milestone.sessions}</span> treinos do {milestone.programName}
          {milestone.since ? ` desde ${formatDayMonth(milestone.since)}` : ''}.
        </>
      ),
      next: coach ? `Bom momento para falar com ${coach} sobre o próximo bloco.` : 'Bom momento para montar o próximo bloco.',
    }
  }
  return {
    title: `${milestone.weeks} semanas seguidas`,
    data: (
      <>
        <span className="jf-num text-[17px] text-foreground">{milestone.trainedDays}</span> {milestone.trainedDays === 1 ? 'dia' : 'dias'} de treino desde {formatDayMonth(milestone.since)}, sem pular uma semana.
      </>
    ),
    next: null,
  }
}

// Marco no Hoje (programa completo a cada 4 ciclos, sequência a cada 4 semanas): troféu discreto, o dado
// que motivou e o "dispensar", que vale para este aparelho. Sem confete.
export function MilestoneCard({ uid, training, program, today, coachName }) {
  const [dismissed, setDismissed] = useState(() => readDismissed(uid))
  const milestone = currentMilestone({ training, program, today }, dismissed)
  if (!milestone) return null
  const text = copy(milestone, firstName(coachName))
  return (
    <section aria-labelledby="marco-titulo" className="jf-surface jf-rise mb-8 rounded-3xl p-5">
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/[0.14] text-primary">
          <Trophy className="size-6" strokeWidth={2} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 id="marco-titulo" className="jf-display text-[1.75rem] leading-none">
            {text.title}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-secondary-foreground">{text.data}</p>
          {text.next && <p className="mt-1 text-[14px] text-muted-foreground">{text.next}</p>}
        </div>
        <Button variant="ghost" size="icon" className="-mr-2 -mt-2 shrink-0" aria-label={`Dispensar: ${text.title}`} onClick={() => setDismissed(dismissMilestone(uid, milestone.id))}>
          <X />
        </Button>
      </div>
      <Link to="/progresso" state={{ from: '/' }} className="-mx-2 mt-3 flex min-h-11 items-center justify-between rounded-xl px-2 text-[15px] font-semibold text-primary hover:bg-secondary/60">
        Ver progresso
        <ChevronRight className="size-5" aria-hidden="true" />
      </Link>
    </section>
  )
}
