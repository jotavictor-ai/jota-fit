import { CircleDashed, Hourglass } from 'lucide-react'

// Placeholder honesto: diz o que vai existir aqui e em que fase chega.
export function EmptyState({ icon: Icon, title, description, upcoming = [], phase }) {
  return (
    <section className="jf-surface rounded-3xl p-6 sm:p-7">
      <Icon className="size-7 text-primary" strokeWidth={1.75} aria-hidden="true" />
      <h2 className="jf-display mt-5 text-[2rem]">{title}</h2>
      <p className="mt-2 max-w-[60ch] text-muted-foreground">{description}</p>

      {upcoming.length > 0 && (
        <ul className="mt-6 space-y-3 border-t border-border/70 pt-5">
          {upcoming.map((item) => (
            <li key={item} className="flex items-start gap-3 text-[15px] text-secondary-foreground">
              <CircleDashed className="mt-0.5 size-[18px] shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary">
        <Hourglass className="size-4" strokeWidth={2} aria-hidden="true" />
        Chega na fase {phase}
      </p>
    </section>
  )
}

export function PageHeader({ title, subtitle }) {
  return (
    <header className="mb-6 mt-4">
      <h1 className="jf-display text-[2.75rem] sm:text-5xl">{title}</h1>
      {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
    </header>
  )
}
