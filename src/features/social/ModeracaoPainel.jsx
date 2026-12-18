import { lazy, Suspense } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { isExplorerOwner } from '@/lib/explorer/owner'

const LazyModeracaoPainel = lazy(() => import('./ModeracaoPainelContent'))

// Casca leve na rota /painel: só o João carrega o código de moderação (não pesa no bundle de Entrada).
export function ModeracaoPainel() {
  const { user } = useAuth()
  if (!isExplorerOwner(user)) return null
  return (
    <Suspense fallback={null}>
      <LazyModeracaoPainel />
    </Suspense>
  )
}
