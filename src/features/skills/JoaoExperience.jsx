const NOTE = 'Cada corpo tem seu tempo.'

export function JoaoExperience({ text, embedded = false }) {
  if (!text) return null
  const story = text.replace(/\s*Cada corpo tem seu tempo[.!]?\s*$/i, '').trim()
  if (embedded) {
    return (
      <div className="space-y-1.5">
        {story && <p className="text-[15px] leading-relaxed text-secondary-foreground">{story}</p>}
        <p className="text-[13px] text-muted-foreground">{NOTE}</p>
      </div>
    )
  }
  return (
    <section aria-label="Na experiência do João" className="mt-3 rounded-3xl border border-primary/25 bg-card px-5 py-4">
      <h2 className="text-[15px] font-semibold text-primary">Na experiência do João</h2>
      {story && <p className="mt-1.5 text-[15px] leading-relaxed">{story}</p>}
      <p className="mt-1 text-sm text-muted-foreground">{NOTE}</p>
    </section>
  )
}
