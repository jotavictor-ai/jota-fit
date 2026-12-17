import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Notice } from '@/components/Notice'
import { useAuth } from '@/features/auth/AuthProvider'
import { useMyCoaches } from '@/features/students/queries'
import { firstName, greeting, todayLabel } from '@/lib/utils'
import { LoadingLine } from '@/components/Feedback'
import { useToday } from '@/features/food/shared'
import { useOwnSkills } from '@/features/skills/queries'
import { FirstArrival } from './FirstArrival'
import { TodayTraining } from './TodayTraining'

const TodayDetails = lazy(() => import('./TodayDetails'))

export function TodayPage() {
  const { user, profile } = useAuth()
  const today = useToday()
  const coaches = useMyCoaches()
  const skills = useOwnSkills()
  const coach = (coaches.data ?? []).find((link) => link.status === 'active')
  const location = useLocation()
  const navigate = useNavigate()
  const name = firstName(profile?.name)
  const [flash, setFlash] = useState(() => location.state?.flash ?? null)

  // Mostra uma vez: limpa o state do histórico para não voltar ao recarregar.
  useEffect(() => {
    if (location.state?.flash) navigate('.', { replace: true, state: null })
  }, [location.state, navigate])

  return (
    <>
      <PageHeader title={name ? `${greeting()}, ${name}` : greeting()} subtitle={todayLabel()} />
      {flash && <Notice onClose={() => setFlash(null)}>{flash}</Notice>}
      <FirstArrival key={user.uid} uid={user.uid} />
      <div className="[&_[aria-labelledby=today-training]>p[role=status]]:min-h-56">
        <TodayTraining
          today={today}
          nextSkill={skills.view?.next}
          skillsView={skills.view}
          between={
            <Suspense fallback={<LoadingLine>Carregando o restante do dia</LoadingLine>}>
              <TodayDetails uid={user.uid} coachName={firstName(coach?.personalName)} skills={skills} />
            </Suspense>
          }
        />
      </div>
    </>
  )
}
