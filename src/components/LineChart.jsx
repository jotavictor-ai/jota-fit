import { useId } from 'react'
import { daysBetween, formatDayMonth } from '@/lib/training/dates'

// Evolução por sessão (SVG próprio): eixo do tempo de verdade (intervalos entre treinos aparecem),
// guias no máximo e no mínimo, ponto em cada sessão e o último destacado.
// `points`: [{ date: 'YYYY-MM-DD', value }] em ordem cronológica.
export function LineChart({ points, format, label, height = 160 }) {
  const gradientId = useId()
  const width = 340
  const top = 10
  const bottom = 26
  const side = 6
  if (!points.length) return null
  const values = points.map((point) => point.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(1, daysBetween(points[0].date, points.at(-1).date))
  const plotBottom = height - bottom
  const plotHeight = plotBottom - top
  const x = (point) => (points.length === 1 ? width / 2 : side + (daysBetween(points[0].date, point.date) / span) * (width - 2 * side))
  const y = (value) => (max === min ? top + plotHeight / 2 : top + (1 - (value - min) / (max - min)) * plotHeight)
  const coords = points.map((point) => [x(point), y(point.value)])
  const line = coords.map(([px, py], index) => `${index ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ')
  const [lastX, lastY] = coords.at(-1)
  const area = `${line} L${lastX.toFixed(1)} ${plotBottom} L${coords[0][0].toFixed(1)} ${plotBottom} Z`
  return (
    <figure className="m-0">
      <figcaption className="mb-2 flex justify-between text-[13px] text-muted-foreground">
        <span>
          máx. <span className="jf-num text-[15px] text-foreground">{format(max)}</span>
        </span>
        {max !== min && (
          <span>
            mín. <span className="jf-num text-[15px] text-foreground">{format(min)}</span>
          </span>
        )}
      </figcaption>
      <svg role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-visible">
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.24" />
            <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
          </linearGradient>
        </defs>
        {(max === min ? [top + plotHeight / 2] : [top, plotBottom]).map((lineY) => (
          <line key={lineY} x1={0} x2={width} y1={lineY} y2={lineY} stroke="hsl(var(--border))" strokeDasharray="3 5" />
        ))}
        {points.length > 1 && <path d={area} fill={`url(#${gradientId})`} />}
        {points.length > 1 && (
          <path d={line} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
        )}
        {coords.slice(0, -1).map(([px, py], index) => (
          <circle key={index} cx={px} cy={py} r="2.75" fill="hsl(var(--card))" stroke="hsl(var(--primary))" strokeWidth="1.75" />
        ))}
        <circle cx={lastX} cy={lastY} r="5" fill="hsl(var(--primary))" stroke="hsl(var(--card))" strokeWidth="2.5" />
        <text x={0} y={height - 4} className="fill-muted-foreground text-[12px]">
          {formatDayMonth(points[0].date)}
        </text>
        {points.length > 1 && (
          <text x={width} y={height - 4} textAnchor="end" className="fill-muted-foreground text-[12px]">
            {formatDayMonth(points.at(-1).date)}
          </text>
        )}
      </svg>
    </figure>
  )
}
