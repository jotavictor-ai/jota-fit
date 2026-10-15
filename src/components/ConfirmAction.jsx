import { useEffect, useId, useRef, useState } from 'react'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// Ação destrutiva em dois toques, no lugar (sem modal). O foco vai para "Cancelar", a saída segura.
export function ConfirmAction({ label, icon: Icon, message, confirmLabel, onConfirm, pending = false, className, panelClassName, size }) {
  const [open, setOpen] = useState(false)
  const cancelRef = useRef(null)
  const triggerRef = useRef(null)
  const wasOpen = useRef(false)
  const messageId = useId()

  useEffect(() => {
    if (open) cancelRef.current?.focus()
    else if (wasOpen.current) triggerRef.current?.focus()
    wasOpen.current = open
  }, [open])

  if (!open) {
    return (
      <Button ref={triggerRef} variant="danger" size={size} className={className} onClick={() => setOpen(true)}>
        {Icon && <Icon />}
        {label}
      </Button>
    )
  }

  return (
    <div
      role="group"
      aria-labelledby={messageId}
      className={cn('jf-toast rounded-2xl bg-destructive/[0.07] p-4 shadow-[inset_0_0_0_1px_hsl(var(--destructive)/0.3)]', panelClassName)}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !pending) setOpen(false)
      }}
    >
      <p id={messageId} className="text-[15px] text-foreground">
        {message}
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button ref={cancelRef} variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={pending}>
          Cancelar
        </Button>
        <Button
          size="sm"
          className="bg-destructive text-destructive-foreground shadow-none hover:bg-destructive/90"
          onClick={onConfirm}
          disabled={pending}
        >
          {pending && <Spinner className="size-4 text-destructive-foreground" />}
          {confirmLabel}
        </Button>
      </div>
    </div>
  )
}
