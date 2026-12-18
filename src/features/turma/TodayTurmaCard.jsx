import { lazy, Suspense } from 'react'

// Ponto de encaixe no Hoje (FROZEN): a lógica e as consultas carregam em import() preguiçoso para proteger o
// orçamento de JS do Hoje.
const TodayTurmaCardBody = lazy(() => import('./TodayTurmaCardBody'))

export function TodayTurmaCard({ uid }) {
  if (!uid) return null
  return (
    <Suspense fallback={null}>
      <TodayTurmaCardBody uid={uid} />
    </Suspense>
  )
}
