import { TodayFood } from '@/features/food/TodayFood'
import { IntakeCard } from '@/features/intake/IntakeCard'
import { TodaySkills } from '@/features/skills/TodaySkills'
import { TodaySupplements } from '@/features/supplements/TodaySupplements'
import { DayProgress } from './DayProgress'
import { TodayTurmaCard } from '@/features/turma/TodayTurmaCard'

export default function TodayDetails({ uid, coachName, skills }) {
  return (
    <>
      <IntakeCard uid={uid} coachName={coachName} />
      <DayProgress uid={uid} />
      <TodayTurmaCard uid={uid} />
      <TodaySkills own={skills} />
      <TodayFood />
      <TodaySupplements />
    </>
  )
}
