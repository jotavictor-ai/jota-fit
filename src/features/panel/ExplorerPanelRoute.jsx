import { lazy, Suspense } from 'react'
import { Spinner } from '@/components/StatusScreen'
import { ModeracaoPainel } from '@/features/social/ModeracaoPainel'

const LazyExplorerPanel = lazy(() => import('./ExplorerPanelPage'))

// Rota /painel sob demanda (React.lazy): fica fora do pacote da entrada e das abas.
export function ExplorerPanelRoute() {
  return (
    <Suspense
      fallback={
        <p role="status" className="flex min-h-14 items-center gap-3 text-sm text-muted-foreground">
          <Spinner className="size-4" />
          Carregando painel
        </p>
      }
    >
      <LazyExplorerPanel />
      <ModeracaoPainel />
    </Suspense>
  )
}
