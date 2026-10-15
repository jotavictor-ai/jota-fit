import { useId } from 'react'

// Mini-gráfico das últimas vezes (SVG próprio): linha ouro, área suave, ponto na última.
export function Sparkline({ values, width = 120, height = 48, label, className }) {
  const gradientId = useId()
  if (!values || values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = 5
  const x = (index) => pad + (index * (width - 2 * pad)) / (values.length - 1)
  const y = (value) => (max === min ? height / 2 : pad + (1 - (value - min) / (max - min)) * (height - 2 * pad))
  const points = values.map((value, index) => [x(index), y(value)])
  const line = points.map(([px, py], index) => `${index ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ')
  const [lastX, lastY] = points.at(-1)
  const area = `${line} L${lastX.toFixed(1)} ${height} L${points[0][0].toFixed(1)} ${height} Z`
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`} width={width} height={height} className={className}>
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.26" />
          <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path d={line} fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lastX} cy={lastY} r="3.5" fill="hsl(var(--primary))" stroke="hsl(var(--card))" strokeWidth="2" />
    </svg>
  )
}
