import { CalendarCheck2 } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { useAuth } from '@/features/auth/AuthProvider'
import { firstName, greeting, todayLabel } from '@/lib/utils'

export function TodayPage() {
  const { profile } = useAuth()
  const name = firstName(profile?.name)

  return (
    <>
      <PageHeader title={name ? `${greeting()}, ${name}` : greeting()} subtitle={todayLabel()} />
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
