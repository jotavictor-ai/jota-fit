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

// Mapa de calor (relatórios): 4 níveis de ouro misturado ao cinza do corpo (opaco: um ouro translúcido
// mostraria o fundo do card, mais escuro que o corpo). Nível 4 = o ouro da marca.
const HEAT_COLORS = ['rgb(111 92 56)', 'rgb(150 119 54)', 'rgb(198 151 52)', GOLD]

function heatData(levels) {
  const byLevel = new Map()
  for (const [muscle, level] of Object.entries(levels ?? {})) {
    if (!KNOWN.has(muscle) || !(level >= 1)) continue
    const key = Math.min(4, Math.round(level))
    if (!byLevel.has(key)) byLevel.set(key, [])
    byLevel.get(key).push(muscle)
  }
  return [...byLevel.entries()].map(([level, muscles]) => ({ name: `nivel-${level}`, muscles, frequency: level }))
}

const HeatFigure = memo(
  function HeatFigure({ view, levels, width }) {
    return (
      <Model
        type={view}
        data={heatData(levels)}
        bodyColor={BODY}
        highlightedColors={HEAT_COLORS}
        style={{ width, height: width * 2 }}
        svgStyle={{ display: 'block', pointerEvents: 'none' }}
      />
    )
  },
  (a, b) => a.view === b.view && a.width === b.width && JSON.stringify(a.levels) === JSON.stringify(b.levels),
)

// Frente e costas pintados pela intensidade de cada músculo (`levels`: { músculo: 1 a 4 }).
export function BodyHeatPair({ levels, width = 120, gap = 12, className }) {
  return (
    <div aria-hidden="true" className={cn('flex shrink-0 justify-center', className)} style={{ gap }}>
      {['anterior', 'posterior'].map((view) => (
        <div key={view} style={{ width, height: width * 2 }}>
          <HeatFigure view={view} levels={levels} width={width} />
        </div>
      ))}
    </div>
  )
}

// Legenda da intensidade: as 4 cores do mapa, de menos a mais séries.
export function HeatLegend({ className }) {
  return (
    <p className={cn('flex items-center gap-2 text-[12px] text-muted-foreground', className)}>
      menos
      <span aria-hidden="true" className="flex gap-1">
        {HEAT_COLORS.map((color) => (
          <span key={color} className="h-2.5 w-5 rounded-full" style={{ backgroundColor: color }} />
        ))}
      </span>
      mais séries
    </p>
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
