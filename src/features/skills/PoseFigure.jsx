import { useId } from 'react'
import { POSE_STATES, renderPoseSvg } from '@/lib/pose/render'
import { cn } from '@/lib/utils'

const STATE_MAP = {
  aguardando: 'em_progresso',
}

function normalizeState(state) {
  if (POSE_STATES.includes(state)) return state
  return STATE_MAP[state] ?? 'disponivel'
}

// Figura de pose da skill pronta para uso no app (ainda não montada em telas nesta fase).
// Fino: delega o desenho ao renderizador puro compartilhado com /calistenia.
export function PoseFigure({
  skill,
  state = 'disponivel',
  size,
  title,
  idSuffix,
  decorative = false,
  className,
  style,
}) {
  const reactId = useId()
  if (!skill?.pose) return null

  const normalized = normalizeState(state)
  const suffix = idSuffix ?? `-${skill.id ?? 'pose'}-${reactId}`
  const svg = renderPoseSvg(skill.pose, {
    state: normalized,
    title: title ?? skill.pose.alt ?? skill.name ?? '',
    size,
    idSuffix: suffix,
  })
  if (!svg) return null

  return (
    <span
      data-pose-state={normalized}
      aria-hidden={decorative ? 'true' : undefined}
      className={cn('inline-flex shrink-0 items-center justify-center', className)}
      style={size ? { width: size, height: size, ...style } : style}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
