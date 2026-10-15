import { Check, Info, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MEDICATION_NOTICE } from '@/lib/supplements/model'
import { cn } from '@/lib/utils'

// Peças dos suplementos e remédios (Hoje, lista, item e o card do personal).

// Círculo do check: vazio com o ✓ apagado; marcado, ouro com o ✓ escuro, que entra por cima (os dois ícones
// ficam no DOM e trocam por opacidade, escala e desfoque). Decorativo: quem diz o estado é o botão.
export function CheckMark({ on, size = 'md', className }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'jf-check relative grid shrink-0 place-items-center rounded-full',
        size === 'md' ? 'size-12' : 'size-9',
        on ? 'bg-primary text-primary-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.25)]' : 'text-muted-foreground/60 shadow-[inset_0_0_0_1.5px_hsl(var(--input))]',
        className,
      )}
    >
      <Check className={cn('jf-check-icon absolute', size === 'md' ? 'size-6' : 'size-[18px]')} strokeWidth={2.25} data-shown={!on} />
      <Check className={cn('jf-check-icon absolute', size === 'md' ? 'size-6' : 'size-[18px]')} strokeWidth={3} data-shown={on} />
    </span>
  )
}

// Só o remédio leva etiqueta (suplemento é o padrão da lista). Tom neutro, sem cor de alerta.
export function KindTag({ kind, className }) {
  if (kind !== 'medicamento') return null
  return <span className={cn('inline-flex h-6 shrink-0 items-center rounded-full bg-secondary px-2 text-[12px] font-semibold text-secondary-foreground', className)}>Remédio</span>
}

// Aviso discreto onde há remédio: o app registra, não orienta.
export function MedicationNotice({ className }) {
  return (
    <p className={cn('flex items-start gap-2 text-[13px] leading-snug text-muted-foreground', className)}>
      <Info className="mt-px size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
      {MEDICATION_NOTICE}
    </p>
  )
}

// Aviso no pé, acima da navegação: o que acabou de mudar e o "Desfazer" (some sozinho em alguns segundos).
export function UndoToast({ undo, onClose }) {
  if (!undo.current) return null
  const { message, undo: run } = undo.current
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-height)+env(safe-area-inset-bottom,0px)+1.5rem)] z-50 flex justify-center px-4">
      <div key={undo.current.id} role="status" className="jf-toast jf-surface-3 pointer-events-auto flex w-full max-w-sm items-center gap-2 rounded-2xl py-1.5 pl-4 pr-1.5">
        <p className="min-w-0 flex-1 py-2 text-[15px]">{message}</p>
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 text-primary"
          onClick={() => {
            onClose()
            run()
          }}
        >
          <Undo2 />
          Desfazer
        </Button>
        <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" aria-label="Fechar aviso" onClick={onClose}>
          <X />
        </Button>
      </div>
    </div>
  )
}
