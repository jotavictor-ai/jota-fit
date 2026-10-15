import { useRef } from 'react'
import { cn } from '@/lib/utils'

// Abas em pílula (padrão de abas do WAI-ARIA: setas trocam, Tab entra no painel). `fill`: as abas ocupam a
// largura toda, cada uma com o próprio texto mais uma folga igual (4 abas cabem em 390 px sem rolar nem
// cortar "Músculos"; com 5, a folga e o texto encolhem um pouco); sem ele, a faixa rola na horizontal.
export function PillTabs({ tabs, value, onChange, label, idPrefix, className, fill = false }) {
  const refs = useRef([])
  const dense = fill && tabs.length >= 5

  function focusAt(index) {
    const next = (index + tabs.length) % tabs.length
    refs.current[next]?.focus()
    onChange(tabs[next].id)
  }

  return (
    <div role="tablist" aria-label={label} className={cn(fill ? (dense ? 'flex gap-1' : 'flex gap-1.5') : 'flex gap-2 overflow-x-auto', className)}>
      {tabs.map((tab, index) => {
        const selected = tab.id === value
        return (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') focusAt(index + 1)
              else if (event.key === 'ArrowLeft') focusAt(index - 1)
              else if (event.key === 'Home') focusAt(0)
              else if (event.key === 'End') focusAt(tabs.length - 1)
              else return
              event.preventDefault()
            }}
            className={cn(
              'jf-press h-11 shrink-0 rounded-full font-semibold',
              dense ? 'text-[14px]' : 'text-[15px]',
              fill ? cn('flex-auto whitespace-nowrap', dense ? 'px-2' : 'px-3') : 'px-5',
              selected ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/70',
            )}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({ idPrefix, id, children, className }) {
  return (
    <div role="tabpanel" id={`${idPrefix}-panel-${id}`} aria-labelledby={`${idPrefix}-tab-${id}`} tabIndex={0} className={cn('focus-visible:outline-offset-4', className)}>
      {children}
    </div>
  )
}
