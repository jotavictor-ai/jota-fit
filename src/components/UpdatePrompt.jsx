import { RefreshCw, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from '@/components/ui/button'

const HOUR = 60 * 60 * 1000

// Aviso discreto de versão nova. O app só recarrega quando a pessoa toca em "Atualizar".
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      setInterval(() => registration.update(), HOUR)
      // Ao voltar para a aba/app, procura versão nova na hora (não espera 1 h).
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {})
      })
    },
  })

  if (!needRefresh) return null

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-height)+env(safe-area-inset-bottom,0px)+1.5rem)] z-50 flex justify-center px-4">
      <div
        role="status"
        className="jf-toast jf-surface-3 pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl py-2 pl-4 pr-2"
      >
        <RefreshCw className="size-[18px] shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
        <p className="flex-1 text-sm">Tem versão nova do app.</p>
        <Button
          size="sm"
          onClick={async () => {
            setNeedRefresh(false)
            try {
              await updateServiceWorker(true)
            } finally {
              // Página aberta sem service worker no controle (ex.: Ctrl+Shift+R) nunca recebe o aviso
              // de "assumiu"; recarrega mesmo assim para não ficar presa no aviso.
              setTimeout(() => window.location.reload(), 1500)
            }
          }}
        >
          Atualizar
        </Button>
        <Button size="icon" variant="ghost" aria-label="Agora não" onClick={() => setNeedRefresh(false)}>
          <X />
        </Button>
      </div>
    </div>
  )
}
