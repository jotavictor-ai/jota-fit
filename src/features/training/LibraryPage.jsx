import { useNavigate } from 'react-router'
import { BackLink } from '@/components/BackLink'
import { PageHeader } from '@/components/PageHeader'
import { LibraryView } from './LibraryView'

export function LibraryPage() {
  const navigate = useNavigate()
  return (
    <>
      <BackLink to="/treino">Treino</BackLink>
      <PageHeader title="Biblioteca" subtitle="Busque pelo nome da academia, pelo apelido ou em inglês." />
      <LibraryView mode="browse" onCreated={(exercise) => navigate(`/treino/exercicio/${encodeURIComponent(exercise.id)}`)} />
    </>
  )
}
