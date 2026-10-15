import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { PageHeader } from '@/components/EmptyState'
import { Notice } from '@/components/Notice'
import { useAuth } from '@/features/auth/AuthProvider'
import { firstName, greeting, todayLabel } from '@/lib/utils'
import { TodayFood } from '@/features/food/TodayFood'
import { TodayTraining } from './TodayTraining'

export function TodayPage() {
  const { profile } = useAuth()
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
      <TodayTraining between={<TodayFood />} />
    </>
  )
}
