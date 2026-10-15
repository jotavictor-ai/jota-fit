// Barras (SVG próprio): volume por semana, calorias por dia, dias na meta. Sem animação: quem muda é o dado.
// bars: [{ key, value (null = sem dado), tone, label?, target? }]. `target` é a meta daquela barra: um traço
// nela e, com `band`, a faixa de ±band em volta (ex.: 0,1 = ±10% das calorias).
const TONES = {
  gold: 'hsl(var(--primary))',
  soft: 'hsl(var(--primary) / 0.4)',
  out: 'hsl(var(--secondary-foreground) / 0.42)',
  open: 'hsl(var(--primary) / 0.22)',
}
// Poucas barras (ex.: 3 semanas) não viram blocos: a barra tem largura máxima e fica no meio da faixa dela.
const MAX_BAR = 30

function barPath(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height)
  return `M${x} ${y + height}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + height}Z`
}

export function BarChart({ bars, label, height = 150, band = 0, max: fixedMax, caption }) {
  const width = 340
  const top = 8
  const bottom = 22
  const plotBottom = height - bottom
  const plotHeight = plotBottom - top
  const peaks = bars.flatMap((bar) => [bar.value ?? 0, bar.target ? bar.target * (1 + band) : 0])
  const max = fixedMax ?? Math.max(1, ...peaks)
  const slot = width / Math.max(1, bars.length)
  const barWidth = Math.min(MAX_BAR, slot - Math.min(8, slot * 0.3))
  const inset = (slot - barWidth) / 2
  const y = (value) => top + (1 - Math.min(value, max) / max) * plotHeight

  return (
    <figure className="m-0">
      {caption && <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px] text-muted-foreground">{caption}</figcaption>}
      <svg role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full">
        <line x1={0} x2={width} y1={plotBottom + 0.5} y2={plotBottom + 0.5} stroke="hsl(var(--border))" />
        {bars.map((bar, index) => {
          const x = index * slot + inset
          const target = bar.target > 0 ? bar.target : null
          return (
            <g key={bar.key}>
              {target && band > 0 && (
                <rect x={index * slot} width={slot} y={y(target * (1 + band))} height={Math.max(0, y(target * (1 - band)) - y(target * (1 + band)))} fill="hsl(var(--primary) / 0.09)" />
              )}
              {bar.value > 0 && (
                <path
                  d={barPath(x, y(bar.value), barWidth, plotBottom - y(bar.value), 4)}
                  fill={TONES[bar.tone] ?? TONES.gold}
                  stroke={bar.tone === 'open' ? 'hsl(var(--primary) / 0.7)' : undefined}
                  strokeWidth={bar.tone === 'open' ? 1.25 : undefined}
                  strokeDasharray={bar.tone === 'open' ? '3 2' : undefined}
                />
              )}
              {bar.value === 0 && <rect x={x} y={plotBottom - 2} width={barWidth} height={2} rx={1} fill="hsl(var(--muted-foreground) / 0.35)" />}
              {bar.value == null && bar.tone !== 'future' && <circle cx={x + barWidth / 2} cy={plotBottom - 3} r={1.6} fill="hsl(var(--muted-foreground) / 0.45)" />}
              {target && (
                <line x1={index * slot + 1} x2={(index + 1) * slot - 1} y1={y(target)} y2={y(target)} stroke="hsl(var(--foreground) / 0.55)" strokeWidth="1.25" strokeDasharray="3 2" />
              )}
              {bar.label && (
                <text x={x + barWidth / 2} y={height - 5} textAnchor="middle" className={bar.strong ? 'fill-foreground text-[12px] font-semibold' : 'fill-muted-foreground text-[12px]'}>
                  {bar.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </figure>
  )
}
