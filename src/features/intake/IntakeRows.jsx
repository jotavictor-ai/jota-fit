import { Link } from 'react-router'
import { ChevronRight, TriangleAlert } from 'lucide-react'
import { summaryRows } from '@/lib/intake/model'
import { cn } from '@/lib/utils'

function RowBody({ row, editable }) {
  return (
    <>
      <span className="w-[6.5rem] shrink-0 pt-px text-[14px] leading-snug text-muted-foreground">
        {row.label}
        <span className="sr-only">: </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('flex items-start gap-1.5 text-[15px] font-medium leading-snug', row.highlight && 'text-primary')}>
          {row.highlight && <TriangleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />}
          <span className="min-w-0 [overflow-wrap:anywhere]">{row.value}</span>
        </span>
        {row.note && <span className="mt-1 block text-[14px] leading-snug text-secondary-foreground [overflow-wrap:anywhere]">“{row.note}”</span>}
      </span>
      {editable && <ChevronRight className="mt-px size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
    </>
  )
}

// Resumo da ficha: uma linha por resposta, rótulo pequeno e valor legível. Limitação em destaque (ouro), com a
// observação do aluno logo abaixo. `editHref(step)`: cada linha abre a pergunta para editar.
export function IntakeRows({ intake, compact = false, editHref, className }) {
  const rows = summaryRows(intake, { compact })
  return (
    <ul className={cn('jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl', className)}>
      {rows.map((row) => (
        <li key={row.label} className={cn(row.highlight && 'bg-primary/[0.06]')}>
          {editHref ? (
            <Link
              to={editHref(row.step)}
              aria-label={`Editar ${row.label.toLowerCase()}: ${row.value}${row.note ? `. ${row.note}` : ''}`}
              className="flex min-h-14 items-start gap-3 px-5 py-3.5 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
            >
              <RowBody row={row} editable />
            </Link>
          ) : (
            <p className="flex min-h-14 items-start gap-3 px-5 py-3.5">
              <RowBody row={row} />
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}
