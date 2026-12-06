import { cn } from '@/lib/utils'

// Pequenos desenhos de objetos do app. O texto e a ação explicam o estado por si.
const gold = 'hsl(var(--primary))'
const ink = 'hsl(var(--card-raised))'
const shapes = {
  programa: <>
    <path d="M15 18 62 9a5 5 0 0 1 6 4l7 37-47 10-8-5Z" fill={ink} />
    <rect x="27" y="16" width="48" height="46" rx="5" fill={ink} />
    <path d="M35 29h19m-19 9h10m-10 9h17" />
    <g stroke={gold} fill={ink} transform="rotate(-22 73 45)">
      <path d="M60 42h26v6H60z"/><rect x="56" y="36" width="7" height="18" rx="2"/><rect x="83" y="36" width="7" height="18" rx="2"/>
    </g>
  </>,
  historico: <>
    <rect x="19" y="13" width="58" height="47" rx="6" fill={ink}/><path d="M19 26h58m-43-18v11m28-11v11M30 36h6m7 0h6m7 0h6m-32 10h6m7 0h6" />
    <circle cx="76" cy="51" r="12" stroke={gold} fill={ink}/><path d="M70 51l4 4 8-9" stroke={gold}/>
  </>,
  skills: <>
    <path d="m17 49 21-17 19 7 24-23" /><path d="m17 49 21-17" stroke={gold}/>
    <circle cx="17" cy="49" r="7" fill={ink} stroke={gold}/><circle cx="38" cy="32" r="5" fill={ink}/>
    <circle cx="57" cy="39" r="5" fill={ink}/><path d="m81 6 9 6v10l-9 6-9-6V12z" fill={ink}/><path d="m78 17 2 2 4-5" stroke={gold}/>
  </>,
  suplementos: <>
    <rect x="29" y="8" width="30" height="10" rx="3" fill={ink}/><path d="M32 18v4l-6 8v24a6 6 0 0 0 6 6h25a6 6 0 0 0 6-6V30l-7-8v-4" fill={ink}/>
    <path d="M27 33h35v16H27M36 12v3m8-3v3m8-3v3"/><path d="M35 41h15" stroke={gold}/>
    <g transform="rotate(-36 73 52)" stroke={gold}><rect x="61" y="46" width="25" height="12" rx="6" fill={ink}/><path d="M74 46v12"/></g>
  </>,
  peso: <>
    <rect x="18" y="13" width="63" height="44" rx="10" fill={ink}/><path d="M31 25q18-13 37 0l-7 10H38z"/>
    <path d="m49 30 8-9" stroke={gold}/><path d="M28 45h7m-7 4h7m29-4h7m-7 4h7"/>
  </>,
  alimentacao: <>
    <ellipse cx="48" cy="34" rx="25" ry="24" fill={ink}/><ellipse cx="48" cy="34" rx="17" ry="16"/>
    <path d="M14 17v12m-5-12v9q0 7 5 7t5-7v-9m-5 16v21m68-23h6V14q-7 6-6 17Zm6 0v23"/>
    <path d="M38 34q8-14 23-8-3 14-17 14m-5 1 13-10" stroke={gold}/>
  </>,
}

function EmptyArt({ kind }) {
  return (
    <svg viewBox="0 0 100 70" width="100" height="70" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      className="h-auto w-[4.5rem] shrink-0 text-muted-foreground/80 sm:w-24">
      {shapes[kind]}
    </svg>
  )
}

export function EmptyState({ title, art = 'historico', children, action, className }) {
  return (
    <section className={cn('jf-surface rounded-3xl p-5 sm:p-6', className)}>
      <div className="flex items-center justify-between gap-4">
        <h2 className="jf-display min-w-0 text-[1.75rem] leading-[1.05] [text-wrap:balance]">{title}</h2>
        <EmptyArt kind={art} />
      </div>
      {children && <p className="mt-2 max-w-[56ch] text-[15px] leading-relaxed text-muted-foreground">{children}</p>}
      {action && <div className="mt-4 flex flex-wrap items-center gap-2">{action}</div>}
    </section>
  )
}
