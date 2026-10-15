// Linha rótulo/valor dentro de um <dl> em superfície.
export function InfoRow({ label, children }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 px-5 py-3">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right text-[15px]">{children}</dd>
    </div>
  )
}
