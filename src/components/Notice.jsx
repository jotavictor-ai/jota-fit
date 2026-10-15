import { CircleCheck, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

// Confirmação curta no topo da tela (ex.: depois de aceitar um convite).
export function Notice({ children, onClose }) {
  return (
    <div role="status" className="jf-toast jf-surface-2 mb-6 flex items-center gap-3 rounded-2xl py-2 pl-4 pr-2">
      <CircleCheck className="size-5 shrink-0 text-accent" strokeWidth={2} aria-hidden="true" />
      <p className="flex-1 py-2 text-[15px]">{children}</p>
      <Button size="icon" variant="ghost" aria-label="Fechar aviso" onClick={onClose}>
        <X />
      </Button>
    </div>
  )
}
