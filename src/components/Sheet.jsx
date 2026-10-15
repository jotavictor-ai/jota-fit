import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// Folha que sobe de baixo, sobre <dialog> nativo: foco preso, Esc fecha, fundo inerte.
// O conteúdo só existe aberto (cada abertura começa do zero).
export function Sheet({ open, onClose, title, subtitle, media, children, footer, className }) {
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      document.documentElement.classList.add('jf-lock')
    } else if (!open && dialog.open) {
      dialog.close()
    }
    if (!open) document.documentElement.classList.remove('jf-lock')
  }, [open])

  useEffect(() => () => document.documentElement.classList.remove('jf-lock'), [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={cn('jf-sheet', className)}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      {open && (
        <>
          <header className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-3">
            <span aria-hidden="true" className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-white/15" />
            {media}
            <div className="min-w-0 flex-1 pt-3">
              <h2 id={titleId} className="jf-display text-[1.75rem] leading-none">
                {title}
              </h2>
              {subtitle && <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>}
            </div>
            <Button size="icon" variant="ghost" className="-mr-2 mt-1" aria-label="Fechar" onClick={onClose}>
              <X />
            </Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
          {footer && <footer className="jf-safe-bottom shrink-0 border-t border-border/70 px-5 pt-3">{footer}</footer>}
        </>
      )}
    </dialog>
  )
}
