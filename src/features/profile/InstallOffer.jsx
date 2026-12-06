import { useState } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { InstallSheet } from './InstallSheet'
import { dismissInstallOffer, requestNativeInstall, useInstallOffer } from './install'

export function InstallOffer() {
  const method = useInstallOffer()
  const [instructions, setInstructions] = useState(false)
  if (!method) return null
  if (instructions && method === 'ios') {
    return <InstallSheet open iphoneOnly onClose={() => {
      setInstructions(false)
      dismissInstallOffer()
    }} />
  }
  return (
    <aside aria-label="Instalar Jota Fit" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-height)+env(safe-area-inset-bottom,0px)+1rem)] z-40 flex justify-center px-4">
      <div className="jf-surface-3 pointer-events-auto flex max-w-full items-center gap-1 rounded-2xl p-1.5">
        <Button size="sm" onClick={method === 'ios' ? () => setInstructions(true) : requestNativeInstall}>
          <Download aria-hidden="true" /> Instalar Jota Fit
        </Button>
        <Button size="sm" variant="ghost" onClick={dismissInstallOffer}>Agora não</Button>
      </div>
    </aside>
  )
}
