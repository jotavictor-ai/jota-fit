import { useRef } from 'react'
import { cn } from '@/lib/utils'

// Segmentado (uma escolha entre poucas, ex.: Semana · Mês · Geral): grupo de rádio do WAI-ARIA, setas
// trocam. A pílula ouro desliza até a escolha (sem movimento com reduced-motion). Alvos de 44 px.
export function Segmented({ options, value, onChange, label, className }) {
  const refs = useRef([])
  const index = Math.max(0, options.findIndex((option) => option.id === value))

  function select(next) {
    const target = (next + options.length) % options.length
    refs.current[target]?.focus()
    onChange(options[target].id)
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('relative grid rounded-full bg-secondary p-1 shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.04)]', className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="jf-segment absolute inset-y-1 left-1 rounded-full bg-primary shadow-[inset_0_1px_0_hsl(0_0%_100%/0.25)]"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((option, position) => {
        const selected = position === index
        return (
          <button
            key={option.id}
            ref={(node) => {
              refs.current[position] = node
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.id)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight' || event.key === 'ArrowDown') select(position + 1)
              else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') select(position - 1)
              else return
              event.preventDefault()
            }}
            className={cn(
              'relative z-10 h-11 rounded-full text-[15px] font-semibold transition-colors duration-150 ease-out',
              selected ? 'text-primary-foreground' : 'text-secondary-foreground hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
