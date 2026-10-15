import { memo } from 'react'
import Model from 'react-body-highlighter'
import { MUSCLES, cropFor } from '@/lib/catalog/muscles'
import { cn } from '@/lib/utils'

// Mapa muscular próprio (react-body-highlighter, MIT): corpo cinza, principal em ouro,
// secundário em ouro apagado. Sempre decorativo: o texto ao lado diz os músculos.
const BODY = 'hsl(240 5% 22%)'
const GOLD = 'hsl(41 92% 58%)'
const GOLD_SOFT = 'hsl(41 92% 58% / 0.38)'
const COLORS = [GOLD_SOFT, GOLD]
const KNOWN = new Set(MUSCLES)

function known(list) {
  return (list ?? []).filter((muscle) => KNOWN.has(muscle))
}

// Frequência 1 = secundário, 2+ = principal (o highlighter pinta pela frequência).
function toData(primary, secondary) {
  const data = []
  const soft = known(secondary)
  const strong = known(primary)
  if (soft.length) data.push({ name: 'secundario', muscles: soft, frequency: 1 })
  if (strong.length) data.push({ name: 'principal', muscles: strong, frequency: 2 })
  return data
}

const Figure = memo(
  function Figure({ view, primary, secondary, width }) {
    return (
      <Model
        type={view === 'posterior' ? 'posterior' : 'anterior'}
        data={toData(primary, secondary)}
        bodyColor={BODY}
        highlightedColors={COLORS}
        style={{ width, height: width * 2 }}
        svgStyle={{ display: 'block', pointerEvents: 'none' }}
      />
    )
  },
  (a, b) =>
    a.view === b.view &&
    a.width === b.width &&
    String(a.primary) === String(b.primary) &&
    String(a.secondary) === String(b.secondary),
)

// Corpo inteiro (frente ou costas) com largura fixa em px.
export function BodyFigure({ view = 'anterior', primary, secondary, width = 64, className }) {
  return (
    <div aria-hidden="true" className={cn('shrink-0', className)} style={{ width, height: width * 2 }}>
      <Figure view={view} primary={primary} secondary={secondary} width={width} />
    </div>
  )
}

// Frente e costas lado a lado (card do dia, aba Músculos).
export function BodyPair({ primary, secondary, width = 62, gap = 6, className }) {
  return (
    <div aria-hidden="true" className={cn('flex shrink-0', className)} style={{ gap }}>
      <BodyFigure view="anterior" primary={primary} secondary={secondary} width={width} />
      <BodyFigure view="posterior" primary={primary} secondary={secondary} width={width} />
    </div>
  )
}

// Recorte na região do músculo-alvo: a janela do foco ocupa a altura e o corpo fica centrado
// (largura em px ou fluida, ex.: '100%').
export function BodyCrop({ view, focus = 'upper', primary, secondary, width, height, className }) {
  const crop = cropFor(focus, primary)
  const scale = height / crop.size
  const bodyWidth = 100 * scale
  return (
    <div aria-hidden="true" className={cn('relative shrink-0 overflow-hidden', className)} style={{ width, height }}>
      <div className="absolute left-1/2" style={{ marginLeft: -bodyWidth / 2, top: -crop.y * scale }}>
        <Figure view={view} primary={primary} secondary={secondary} width={bodyWidth} />
      </div>
    </div>
  )
}

// Thumb quadrado das listas (60 px no padrão aprovado).
export function MuscleThumb({ size = 60, className, ...props }) {
  return (
    <BodyCrop {...props} width={size} height={size} className={cn('rounded-xl bg-[hsl(240_5%_13%)]', className)} />
  )
}
