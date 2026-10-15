import { useParams } from 'react-router'
import { Timer } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { EmptyState, PageHeader } from '@/components/EmptyState'
import { useAuth } from '@/features/auth/AuthProvider'
import { useActiveProgram } from './queries'

// A sessão ativa é a fase 3. Aqui só o aviso honesto, com o caminho de volta para a lista do dia.
export function SessionPage() {
  const { dayId } = useParams()
  const { user } = useAuth()
  const active = useActiveProgram(user.uid)
  const day = active.data?.days?.find((item) => item.id === dayId)

  return (
    <>
      <BackLink to={`/treino/dia/${dayId}`}>{day?.name ?? 'Dia'}</BackLink>
      <PageHeader title={day ? `Sessão do ${day.name}` : 'Sessão'} subtitle="Registrar as séries no app ainda não está pronto." />
      <EmptyState
        icon={Timer}
        title="Por enquanto, siga a lista do dia"
        description="O esquema, o descanso e a observação de cada exercício já estão na lista. Registrar carga e repetições aqui chega na próxima fase."
        upcoming={[
          'Cronômetro da sessão e descanso com som e vibração',
          'Séries já preenchidas com a carga da última vez',
          'Resumo no fim, comparando com o treino anterior',
        ]}
        phase={3}
      />
    </>
  )
}
