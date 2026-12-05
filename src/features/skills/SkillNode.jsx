import { Check, Clock3, Crown, Lock, Repeat2, Timer } from 'lucide-react'
import { cn } from '@/lib/utils'

// O nó da árvore (decorativo: o texto ao lado diz o nome e o estado). Conquistada = ouro cheio com check;
// aguardando validação = ouro claro com check e relógio; em progresso = anel com o quanto falta do critério e o %;
// disponível = contorno ouro com o tipo (segurar ou repetições); bloqueada = cinza com cadeado.
export function SkillNode({ skill, state, score = 0, size = 64, next = false, className, iconClassName, style }) {
  const icon = Math.round(size * 0.4)
  return (
    <span
      aria-hidden="true"
      data-state={state}
      data-next={next ? 'true' : undefined}
      className={cn('jf-node relative grid shrink-0 place-items-center rounded-full', className)}
      style={{ width: size, height: size, ...style }}
    >
      {state === 'em_progresso' && <ProgressArc size={size} value={score} />}
      <NodeIcon skill={skill} state={state} size={size} icon={icon} score={score} className={iconClassName} />
      {skill?.boss && (
        <span className="absolute -right-1 -top-1 grid place-items-center rounded-full bg-primary text-primary-foreground" style={{ width: size * 0.38, height: size * 0.38 }}>
          <Crown strokeWidth={2.4} style={{ width: size * 0.25, height: size * 0.25 }} />
        </span>
      )}
      {state === 'aguardando' && (
        <span
          className="absolute grid place-items-center rounded-full bg-background text-primary"
          style={{ width: size * 0.4, height: size * 0.4, right: -size * 0.04, bottom: -size * 0.04 }}
        >
          <Clock3 strokeWidth={2.4} style={{ width: size * 0.26, height: size * 0.26 }} />
        </span>
      )}
    </span>
  )
}

function NodeIcon({ skill, state, size, icon, score, className }) {
  if (state === 'conquistada') return <Check className={cn('text-primary-foreground', className)} strokeWidth={3} style={{ width: icon, height: icon }} />
  if (state === 'aguardando') return <Check className={cn('text-primary', className)} strokeWidth={3} style={{ width: icon, height: icon }} />
  if (state === 'bloqueada') return <Lock className={cn('text-muted-foreground/70', className)} strokeWidth={2} style={{ width: icon * 0.78, height: icon * 0.78 }} />
  if (state === 'em_progresso') {
    return (
      <span className="jf-num relative leading-none text-foreground" style={{ fontSize: Math.max(13, size * 0.27) }}>
        {Math.round(score * 100)}
        <span className="text-muted-foreground" style={{ fontSize: Math.max(11, size * 0.17) }}>
          %
        </span>
      </span>
    )
  }
  const Kind = skill?.kind === 'hold' ? Timer : Repeat2
  return <Kind className={cn('text-primary', className)} strokeWidth={2} style={{ width: icon * 0.9, height: icon * 0.9 }} />
}

// Anel do critério: trilho neutro e o arco ouro do quanto a melhor tentativa chega da meta.
function ProgressArc({ size, value }) {
  const stroke = Math.max(3, size * 0.065)
  const radius = (size - stroke) / 2
  const length = 2 * Math.PI * radius
  const clamped = Math.min(1, Math.max(0, value))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="hsl(var(--secondary))" strokeWidth={stroke} />
      {clamped > 0 && (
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
      )}
    </svg>
  )
}
