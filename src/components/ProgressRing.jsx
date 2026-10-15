import { cn } from '@/lib/utils'

// Anel de progresso (SVG próprio). Só com dado real: `value` de 0 a 1. Sem animação: quem atualiza é o dado.
export function ProgressRing({ value, size = 56, stroke = 5, label, className, children }) {
  const radius = (size - stroke) / 2
  const length = 2 * Math.PI * radius
  const clamped = Math.min(1, Math.max(0, value ?? 0))
  return (
    <div
      className={cn('relative grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="hsl(var(--secondary))" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - clamped)}
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  )
}
