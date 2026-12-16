import { POSE_STATES, renderPoseSvg } from '@/lib/pose/render'
import { cn } from '@/lib/utils'

const STATE_MAP = {
  aguardando: 'em_progresso',
}

// Cache puro por objeto de pose -> (estado, tamanho, título, sufixo).
// O renderizador é puro e determinístico; evita recalcular a cinemática dos 130 nós do mapa a cada navegação.
const svgCache = new WeakMap()

function normalizeState(state) {
  if (POSE_STATES.includes(state)) return state
  return STATE_MAP[state] ?? 'disponivel'
}

function getCachedPoseSvg(pose, options) {
  if (!pose || typeof pose !== 'object') return null
  let byKey = svgCache.get(pose)
  if (!byKey) {
    byKey = new Map()
    svgCache.set(pose, byKey)
  }
  const key = `${options.state}|${options.size ?? ''}|${options.title}|${options.idSuffix}`
  if (byKey.has(key)) return byKey.get(key)
  const svg = renderPoseSvg(pose, options)
  if (svg) byKey.set(key, svg)
  return svg
}

// Figura de pose da skill no app: delega ao renderizador compartilhado com /calistenia,
// com cache determinístico por skill, estado e tamanho.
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
  if (!skill?.pose) return null

  const normalized = normalizeState(state)
  const resolvedTitle = title ?? skill.pose.alt ?? skill.name ?? ''
  const suffix = idSuffix ?? `-${skill.id ?? 'pose'}-${normalized}-${size ?? 'auto'}`
  const svg = getCachedPoseSvg(skill.pose, {
    state: normalized,
    title: resolvedTitle,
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
