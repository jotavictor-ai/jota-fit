import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { CalendarCheck2 } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { Notice } from '@/components/Notice'
import { useAuth } from '@/features/auth/AuthProvider'
import { firstName, greeting, todayLabel } from '@/lib/utils'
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
      <TodayTraining />
      <EmptyState
        icon={CalendarCheck2}
        title="O que foi feito hoje"
        description="Marcar as séries do treino, ver o que falta e a sequência de dias treinados também vai ficar nesta tela."
        upcoming={['Sessão com séries e descanso, direto daqui', 'Treino do dia seguindo a ordem que você faz', 'Sequência de dias treinados']}
        phase={3}
      />
    </>
  )
}
