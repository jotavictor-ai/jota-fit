import { Users } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/EmptyState'

export function StudentsPage() {
  return (
    <>
      <PageHeader title="Alunos" subtitle="Quem treina com você." />
      <EmptyState
        icon={Users}
        title="Seus alunos ficam aqui"
        description="Convide o aluno por link. Quando ele aceitar, você vê o treino e a dieta dele e monta o programa."
        upcoming={['Convite por link', 'Lista de alunos ativos', 'Programa e metas de cada aluno']}
        phase={1}
      />
    </>
  )
}
