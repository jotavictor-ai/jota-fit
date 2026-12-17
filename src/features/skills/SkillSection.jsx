import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

// Seção recolhível acessível (toque + teclado: Tab, Enter, Espaço) sem barra de rolagem.
// Usa <h2> + <button aria-expanded aria-controls> e `inert` no painel fechado para o foco não vazar.
export function SkillSection({ id, title, meta, open, onToggle, className, children }) {
  const reactId = useId()
  const triggerId = id ? `skill-sec-btn-${id}` : `skill-sec-btn-${reactId}`
  const panelId = id ? `skill-sec-panel-${id}` : `skill-sec-panel-${reactId}`

  return (
    <div className={cn('min-w-0', className)} data-skill-section={id ?? undefined}>
      <h2>
        <button
          id={triggerId}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className="jf-acc-trigger flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 sm:px-5"
        >
          <span data-skill-section-title="" className="min-w-0 flex-1 text-[15px] font-semibold text-foreground">
            {title}
          </span>
          {meta && <span className="shrink-0 text-[13px] text-muted-foreground">{meta}</span>}
          <ChevronDown
            className={cn('jf-acc-chevron size-5 shrink-0', open ? 'text-primary' : 'text-muted-foreground')}
            strokeWidth={2}
            aria-hidden="true"
          />
        </button>
      </h2>
      <div
        id={panelId}
        role="region"
        aria-labelledby={triggerId}
        aria-hidden={!open}
        inert={!open}
        data-open={open ? 'true' : 'false'}
        className="jf-acc-panel"
      >
        <div className="jf-acc-inner">
          <div className="px-4 pb-5 pt-1 sm:px-5">{children}</div>
        </div>
      </div>
    </div>
  )
}
