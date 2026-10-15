import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { CalendarCheck2 } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { Notice } from '@/components/Notice'
import { useAuth } from '@/features/auth/AuthProvider'
import { firstName, greeting, todayLabel } from '@/lib/utils'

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
      <EmptyState
        icon={CalendarCheck2}
        title="Seu dia aparece aqui"
        description="O treino de hoje, as refeições e a água ficam nesta tela, com o que já foi feito e o que falta."
        upcoming={['Treino do dia com séries e descanso', 'Calorias e macros contra a meta', 'Sequência de dias treinados']}
        phase={3}
      />
    </>
  )
}
