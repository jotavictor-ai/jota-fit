export function PageHeader({ title, subtitle }) {
  return (
    <header className="mb-6 mt-4">
      <h1 className="jf-display text-[2.75rem] sm:text-5xl">{title}</h1>
      {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
    </header>
  )
}
