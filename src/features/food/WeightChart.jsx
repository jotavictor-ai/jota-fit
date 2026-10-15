import { useId } from 'react'
import { formatKgValue, trendSeries } from '@/lib/food/weight'
import { daysBetween, formatDayMonth } from '@/lib/training/dates'

// Peso no tempo (SVG próprio): cada registro é um ponto real; a linha é a tendência (média de 7 dias);
// a meta, quando existe, é uma linha tracejada. Eixo do tempo de verdade (intervalos aparecem).
export function WeightChart({ entries, targetKg, height = 190 }) {
  const gradientId = useId()
  const width = 340
  const top = 14
  const bottom = 26
  const side = 8
  if (!entries.length) return null
  const trend = trendSeries(entries)
  const values = [...entries.map((entry) => entry.weightKg), ...trend.map((entry) => entry.weightKg)]
  if (targetKg) values.push(targetKg)
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (max - min < 1) {
    // Faixa mínima de 1 kg: oscilação de 200 g não vira montanha.
    const middle = (max + min) / 2
    min = middle - 0.5
    max = middle + 0.5
  }
  const first = entries[0].date
  const last = entries.at(-1).date
  const span = Math.max(1, daysBetween(first, last))
  const plotBottom = height - bottom
  const plotHeight = plotBottom - top
  const x = (date) => (entries.length === 1 ? width / 2 : side + (daysBetween(first, date) / span) * (width - 2 * side))
  const y = (kg) => top + (1 - (kg - min) / (max - min)) * plotHeight
  const line = trend.map((point, index) => `${index ? 'L' : 'M'}${x(point.date).toFixed(1)} ${y(point.weightKg).toFixed(1)}`).join(' ')
  const area = `${line} L${x(last).toFixed(1)} ${plotBottom} L${x(first).toFixed(1)} ${plotBottom} Z`
  const lastEntry = entries.at(-1)
  const label = `Peso de ${formatDayMonth(first)} a ${formatDayMonth(last)}: de ${formatKgValue(entries[0].weightKg)} para ${formatKgValue(lastEntry.weightKg)} kg; tendência ${formatKgValue(trend.at(-1).weightKg)} kg${targetKg ? `; meta ${formatKgValue(targetKg)} kg` : ''}.`

  return (
    <figure className="m-0">
      <figcaption className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rounded-full shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]" />
          registro
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-primary" />
          tendência (7 dias)
        </span>
        {targetKg ? (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-0 w-4 border-t border-dashed border-muted-foreground" />
            meta
          </span>
        ) : null}
      </figcaption>
      <svg role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-visible">
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.18" />
            <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[top, plotBottom].map((lineY, index) => {
          const value = index ? min : max
          return (
            <g key={lineY}>
              <line x1={0} x2={width} y1={lineY} y2={lineY} stroke="hsl(var(--border))" strokeDasharray="3 5" />
              {!(targetKg && Math.abs(value - targetKg) < 0.05) && (
                <text x={width} y={lineY - 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
                  {formatKgValue(value)}
                </text>
              )}
            </g>
          )
        })}
        {targetKg ? (
          <g>
            <line x1={0} x2={width} y1={y(targetKg)} y2={y(targetKg)} stroke="hsl(var(--muted-foreground))" strokeDasharray="5 5" strokeWidth="1.25" />
            <text x={2} y={y(targetKg) - 5} className="fill-muted-foreground text-[11px]">
              meta {formatKgValue(targetKg)}
            </text>
          </g>
        ) : null}
        {entries.length > 1 && <path d={area} fill={`url(#${gradientId})`} />}
        {entries.length > 1 && <path d={line} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {entries.slice(0, -1).map((entry) => (
          <circle key={entry.date} cx={x(entry.date)} cy={y(entry.weightKg)} r="3" fill="hsl(var(--card))" stroke="hsl(var(--primary) / 0.75)" strokeWidth="1.5" />
        ))}
        <circle cx={x(lastEntry.date)} cy={y(lastEntry.weightKg)} r="5" fill="hsl(var(--primary))" stroke="hsl(var(--card))" strokeWidth="2.5" />
        <text x={0} y={height - 4} className="fill-muted-foreground text-[12px]">
          {formatDayMonth(first)}
        </text>
        {entries.length > 1 && (
          <text x={width} y={height - 4} textAnchor="end" className="fill-muted-foreground text-[12px]">
            {formatDayMonth(last)}
          </text>
        )}
      </svg>
    </figure>
  )
}
