import { TodayFood } from '@/features/food/TodayFood'
import { IntakeCard } from '@/features/intake/IntakeCard'
import { TodaySkills } from '@/features/skills/TodaySkills'
import { TodaySupplements } from '@/features/supplements/TodaySupplements'
import { DayProgress } from './DayProgress'

export default function TodayDetails({ uid, coachName, skills }) {
  return (
    <>
      <IntakeCard uid={uid} coachName={coachName} />
      <DayProgress uid={uid} />
      <TodaySkills own={skills} />
      <TodayFood />
      <TodaySupplements />
    </>
  )
}
