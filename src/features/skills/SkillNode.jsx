import { Check, Clock3, Crown, Lock, Repeat2, Timer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PoseFigure } from './PoseFigure'

// Abaixo de 40 px (32, 34 e 36 px) o diâmetro interno do círculo com anel e selo não dá leitura limpa para a
// silhueta completa; nesses tamanhos compactos o nó mantém o ícone clássico.
const MIN_POSE_SIZE = 40

// O nó da árvore (decorativo: o texto ao lado diz o nome e o estado).
// Com pose (>= 40 px): silhueta da skill nos 5 estados (bloqueada apagada + cadeado no canto, disponível em ouro
// claro com contorno, em progresso em ouro + anel + % legível na base, aguardando com figura conquistada + relógio
// no canto, conquistada em ouro cheio sobre medalhão escuro + check no canto). Sem pose: ícone original.
export function SkillNode({ skill, state, score = 0, size = 64, next = false, className, iconClassName, style }) {
  const showPose = Boolean(skill?.pose) && size >= MIN_POSE_SIZE
  const icon = Math.round(size * 0.4)
  const badgeSize = Math.max(18, Math.round(size * 0.34))
  const badgeIcon = Math.max(10, Math.round(badgeSize * 0.58))
  const badgeOffset = -Math.round(size * 0.04)

  return (
    <span
      aria-hidden="true"
      data-state={state}
      data-next={next ? 'true' : undefined}
      data-pose={showPose ? 'true' : undefined}
      data-compact={showPose && size <= 44 ? 'true' : undefined}
      className={cn('jf-node relative grid shrink-0 place-items-center rounded-full', showPose && 'jf-pose-node', className)}
      style={{ width: size, height: size, ...style }}
    >
      {state === 'em_progresso' && <ProgressArc size={size} value={score} />}
      {showPose ? (
        <PoseNodeContent skill={skill} state={state} size={size} />
      ) : (
        <NodeIcon skill={skill} state={state} size={size} icon={icon} score={score} className={iconClassName} />
      )}
      {skill?.boss && (
        <span
          data-badge="boss"
          className="absolute -right-1 -top-1 z-[3] grid place-items-center rounded-full bg-primary text-primary-foreground"
          style={{ width: size * 0.38, height: size * 0.38 }}
        >
          <Crown strokeWidth={2.4} style={{ width: size * 0.25, height: size * 0.25 }} />
        </span>
      )}
      {showPose && state === 'conquistada' && (
        <span
          data-badge="conquistada"
          className="jf-pose-node-badge jf-pose-node-badge--done absolute z-[2] grid place-items-center rounded-full bg-primary text-primary-foreground"
          style={{ width: badgeSize, height: badgeSize, right: badgeOffset, bottom: badgeOffset }}
        >
          <Check strokeWidth={3.2} style={{ width: badgeIcon, height: badgeIcon }} />
        </span>
      )}
      {showPose && state === 'bloqueada' && (
        <span
          data-badge="bloqueada"
          className="jf-pose-node-badge jf-pose-node-badge--locked absolute z-[2] grid place-items-center rounded-full text-muted-foreground"
          style={{ width: badgeSize, height: badgeSize, right: badgeOffset, bottom: badgeOffset }}
        >
          <Lock strokeWidth={2.4} style={{ width: Math.round(badgeIcon * 0.92), height: Math.round(badgeIcon * 0.92) }} />
        </span>
      )}
      {state === 'aguardando' && (
        <span
          data-badge="aguardando"
          className={cn(
            'absolute z-[2] grid place-items-center rounded-full bg-background text-primary',
            showPose && 'jf-pose-node-badge jf-pose-node-badge--waiting',
          )}
          style={
            showPose
              ? { width: badgeSize, height: badgeSize, right: badgeOffset, bottom: badgeOffset }
              : { width: size * 0.4, height: size * 0.4, right: -size * 0.04, bottom: -size * 0.04 }
          }
        >
          <Clock3 strokeWidth={2.4} style={{ width: showPose ? Math.round(badgeIcon * 1.05) : size * 0.26, height: showPose ? Math.round(badgeIcon * 1.05) : size * 0.26 }} />
        </span>
      )}
      {showPose && state === 'em_progresso' && (
        <span
          data-badge="progresso"
          className="jf-pose-node-pct jf-num absolute left-1/2 z-[2] inline-flex -translate-x-1/2 items-center rounded-full font-bold leading-none text-foreground"
          style={{
            bottom: size >= 64 ? -3 : -2,
            fontSize: size >= 80 ? 13 : size >= 56 ? 12 : 11,
            padding: size >= 64 ? '2px 6px' : '1.5px 5px',
          }}
        >
          {Math.round(score * 100)}
          <span className="text-primary">%</span>
        </span>
      )}
    </span>
  )
}

function PoseNodeContent({ skill, state, size }) {
  // No app, "aguardando validação" mostra a figura conquistada com o relógio no canto (TASK).
  const poseState = state === 'aguardando' ? 'conquistada' : state
  const isProgress = state === 'em_progresso'
  const stroke = isProgress ? Math.max(3, size * 0.065) : state === 'aguardando' ? 2 : 2.5
  const stageInset = isProgress ? Math.ceil(stroke) + 1 : state === 'aguardando' ? 2 : 3
  const poseSize = Math.round(size * (isProgress ? 0.78 : size <= 44 ? 0.8 : 0.78))

  return (
    <span
      className="jf-pose-node-stage absolute grid place-items-center overflow-hidden rounded-full"
      style={{ inset: stageInset }}
    >
      <PoseFigure
        skill={skill}
        state={poseState}
        size={poseSize}
        decorative
        className={isProgress ? 'jf-pose-node-figure jf-pose-node-figure--progress' : 'jf-pose-node-figure'}
      />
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
