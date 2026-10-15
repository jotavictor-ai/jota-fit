import { Dumbbell } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/EmptyState'

export function TrainingPage() {
  return (
    <>
      <PageHeader title="Treino" subtitle="O programa que o seu personal montou para você." />
      <EmptyState
        icon={Dumbbell}
        title="Seu programa vem do personal"
        description="Quando o programa estiver pronto, os dias e os exercícios aparecem aqui, prontos para começar a sessão."
        upcoming={[
          'Programa com os dias da semana',
          'Exercícios com séries, repetições e carga',
          'Histórico e progresso de cada exercício',
        ]}
        phase={2}
      />
    </>
  )
}
