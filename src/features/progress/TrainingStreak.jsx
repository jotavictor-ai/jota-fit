import { CalendarCheck } from 'lucide-react'
import { trainingDayStreak } from '@/lib/training/stats'
import { cn } from '@/lib/utils'

export function TrainingStreak({ calendar, today, className }) {
  const { days, through } = trainingDayStreak(calendar, today)
  if (!days) return null
  return (
    <p className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', className)}>
      <CalendarCheck aria-hidden="true" className="size-5 text-primary" strokeWidth={1.75} />
      <span className="text-[15px] font-semibold">
        <strong className="jf-num mr-1 text-[1.75rem] leading-none text-primary">{days}</strong>
        {days === 1 ? 'dia de treino' : 'dias seguidos de treino'}
      </span>
      <span className="ml-auto text-[13px] text-muted-foreground">{through === today ? 'Até hoje' : 'Até ontem'}</span>
    </p>
  )
}
