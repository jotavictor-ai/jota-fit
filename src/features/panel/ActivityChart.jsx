import { useRef, useState } from 'react'
import { formatInt } from '@/lib/explorer/stats'
import { cn, plural } from '@/lib/utils'

const WIDTH = 360
const HEIGHT = 188
const PAD_LEFT = 6
const PAD_RIGHT = 6
const TOP = 34
const PLOT_BOTTOM = 158
const PLOT_HEIGHT = PLOT_BOTTOM - TOP

function barPath(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height)
  return `M${x} ${y + height}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + height}Z`
}

function defaultSelectedIndex(series) {
  for (let i = series.length - 1; i >= 0; i -= 1) {
    if (series[i].visita > 0 || series[i].conta > 0) return i
  }
  return Math.max(0, series.length - 1)
}

function visibleLabelSet(length, mode) {
  if (mode === 'week' || length <= 10) {
    return new Set(Array.from({ length }, (_, idx) => idx))
  }
  const indices = new Set([0, length - 1])
  const step = Math.round((length - 1) / 4)
  for (let i = step; i < length - 2; i += step) indices.add(i)
  return indices
}

export function ActivityChart({ series, mode, peak, totalContas }) {
  const [selectedIndex, setSelectedIndex] = useState(() => defaultSelectedIndex(series))
  const itemRefs = useRef([])

  const safeIndex = Math.min(selectedIndex, Math.max(0, series.length - 1))
  const active = series[safeIndex] ?? null
  const maxVisits = Math.max(1, ...series.map((item) => item.visita))
  const plotWidth = WIDTH - PAD_LEFT - PAD_RIGHT
  const count = Math.max(1, series.length)
  const slot = plotWidth / count
  const dense = count > 10
  const maxBarWidth = dense ? 9 : 28
  const gap = dense ? Math.max(2, slot * 0.24) : Math.min(10, slot * 0.28)
  const barWidth = Math.max(3, Math.min(maxBarWidth, slot - gap))
  const inset = (slot - barWidth) / 2
  const barRadius = dense ? 2.5 : 5
  const labelIndexes = visibleLabelSet(count, mode)

  const yOf = (value) => TOP + (1 - Math.min(value, maxVisits) / maxVisits) * PLOT_HEIGHT
  const midY = TOP + PLOT_HEIGHT / 2

  const chartLabel = mode === 'week'
    ? `Visitas por semana nas últimas ${series.length} semanas. Pico: ${peak ? `${formatInt(peak.visita)} visitas (${peak.fullLabel})` : 'sem dados'}. ${plural(totalContas, 'conta nova', 'contas novas')}.`
    : `Visitas por dia nos últimos ${series.length} dias. Pico: ${peak ? `${formatInt(peak.visita)} visitas (${peak.fullLabel})` : 'sem dados'}. ${plural(totalContas, 'conta nova', 'contas novas')}.`

  function focusBar(next) {
    const target = (next + series.length) % series.length
    setSelectedIndex(target)
    itemRefs.current[target]?.focus()
  }

  return (
    <figure className="m-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[13px] text-muted-foreground">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-[3px] bg-primary" aria-hidden="true" />
            Visitas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-full bg-accent" aria-hidden="true" />
            Contas novas
          </span>
        </div>
        {peak && peak.visita > 0 && (
          <span>
            pico <span className="jf-num text-[15px] text-foreground">{formatInt(peak.visita)}</span>
          </span>
        )}
      </div>

      <svg
        role="group"
        aria-label={chartLabel}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block h-auto w-full select-none overflow-visible"
      >
        <line
          x1={PAD_LEFT}
          x2={WIDTH - PAD_RIGHT}
          y1={TOP}
          y2={TOP}
          stroke="hsl(var(--border) / 0.45)"
          strokeDasharray="2 3"
        />
        <line
          x1={PAD_LEFT}
          x2={WIDTH - PAD_RIGHT}
          y1={midY}
          y2={midY}
          stroke="hsl(var(--border) / 0.35)"
          strokeDasharray="2 3"
        />
        <line
          x1={PAD_LEFT}
          x2={WIDTH - PAD_RIGHT}
          y1={PLOT_BOTTOM + 0.5}
          y2={PLOT_BOTTOM + 0.5}
          stroke="hsl(var(--border))"
        />

        {series.map((item, index) => {
          const slotX = PAD_LEFT + index * slot
          const x = slotX + inset
          const cx = x + barWidth / 2
          const isSelected = index === safeIndex
          const hasVisits = item.visita > 0
          const hasContas = item.conta > 0
          const barTop = hasVisits ? Math.min(PLOT_BOTTOM - 4, yOf(item.visita)) : PLOT_BOTTOM
          const barHeight = Math.max(0, PLOT_BOTTOM - barTop)
          const markerY = hasVisits ? Math.max(18, barTop - 10) : PLOT_BOTTOM - 12

          const fill = isSelected
            ? 'hsl(var(--primary-strong))'
            : item.isCurrent
              ? 'hsl(var(--primary))'
              : 'hsl(var(--primary) / 0.62)'

          const ariaText = `${item.fullLabel}: ${plural(item.visita, 'visita', 'visitas')}, ${plural(item.clique, 'clique', 'cliques')}, ${plural(item.teste, 'teste', 'testes')}, ${plural(item.conta, 'conta nova', 'contas novas')}`

          return (
            <g
              key={item.key}
              ref={(node) => {
                itemRefs.current[index] = node
              }}
              role="button"
              tabIndex={isSelected ? 0 : -1}
              aria-label={ariaText}
              aria-pressed={isSelected}
              onClick={() => setSelectedIndex(index)}
              onFocus={() => setSelectedIndex(index)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                  event.preventDefault()
                  focusBar(index + 1)
                } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                  event.preventDefault()
                  focusBar(index - 1)
                } else if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  setSelectedIndex(index)
                }
              }}
              className="cursor-pointer outline-none"
            >
              {isSelected && (
                <rect
                  x={slotX + 0.5}
                  y={4}
                  width={Math.max(4, slot - 1)}
                  height={PLOT_BOTTOM - 4}
                  rx={dense ? 3 : 8}
                  fill="hsl(var(--primary) / 0.08)"
                />
              )}

              {hasVisits ? (
                <path d={barPath(x, barTop, barWidth, barHeight, barRadius)} fill={fill} />
              ) : (
                <rect
                  x={x}
                  y={PLOT_BOTTOM - 2}
                  width={barWidth}
                  height={2}
                  rx={1}
                  fill={isSelected ? 'hsl(var(--primary) / 0.55)' : 'hsl(var(--muted-foreground) / 0.28)'}
                />
              )}

              {hasContas && (
                <g aria-hidden="true">
                  <line
                    x1={cx}
                    x2={cx}
                    y1={hasVisits ? barTop - 1 : PLOT_BOTTOM - 2}
                    y2={markerY + 3}
                    stroke="hsl(var(--accent) / 0.65)"
                    strokeWidth="1.25"
                  />
                  <circle
                    cx={cx}
                    cy={markerY}
                    r={dense ? 3.2 : 4.2}
                    fill="hsl(var(--accent))"
                    stroke="hsl(var(--card))"
                    strokeWidth="1.6"
                  />
                  {!dense && (
                    <text
                      x={cx}
                      y={markerY - 6.5}
                      textAnchor="middle"
                      className="fill-accent text-[10px] font-bold"
                    >
                      +{item.conta}
                    </text>
                  )}
                </g>
              )}

              {labelIndexes.has(index) && (
                <text
                  x={cx}
                  y={HEIGHT - 8}
                  textAnchor="middle"
                  className={cn(
                    'text-[11px]',
                    isSelected || item.isCurrent ? 'fill-foreground font-semibold' : 'fill-muted-foreground',
                  )}
                >
                  {item.label}
                </text>
              )}

              <rect
                x={slotX}
                y={0}
                width={slot}
                height={HEIGHT}
                fill="transparent"
              />
            </g>
          )
        })}
      </svg>

      {active && (
        <figcaption className="mt-3 rounded-2xl bg-secondary/55 px-3.5 py-2.5 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-foreground">
              {active.fullLabel}
              {active.isCurrent && <span className="ml-1.5 font-normal text-primary">atual</span>}
            </span>
            {active.conta > 0 && (
              <span className="jf-tabular rounded-full bg-accent/15 px-2.5 py-0.5 text-[12px] font-semibold text-accent">
                +{formatInt(active.conta)} {active.conta === 1 ? 'conta nova' : 'contas novas'}
              </span>
            )}
          </div>
          <p className="jf-tabular mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-muted-foreground">
            <span>
              <strong className="font-semibold text-foreground">{formatInt(active.visita)}</strong>{' '}
              {active.visita === 1 ? 'visita' : 'visitas'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-foreground">{formatInt(active.clique)}</strong>{' '}
              {active.clique === 1 ? 'clique' : 'cliques'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-foreground">{formatInt(active.teste)}</strong>{' '}
              {active.teste === 1 ? 'teste' : 'testes'}
            </span>
          </p>
        </figcaption>
      )}
    </figure>
  )
}
