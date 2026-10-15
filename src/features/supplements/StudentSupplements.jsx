import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { errorMessage } from '@/lib/errors'
import { weekAdherence } from '@/lib/supplements/history'
import { formatWeekday } from '@/lib/training/dates'
import { cn } from '@/lib/utils'
import { useSupplementStats, useSupplements } from './queries'

// Bolinha do dia: tomado em ouro; previsto e não tomado em cinza; hoje ainda em aberto com contorno;
// tomado fora dos dias do item em ouro apagado; fora da frequência, futuro ou antes do cadastro, quase some.
const DOT = {
  taken: 'bg-primary',
  extra: 'bg-primary/45',
  missed: 'bg-secondary-foreground/35',
  open: 'shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]',
  future: 'bg-secondary',
  off: 'bg-secondary/40',
  before: 'bg-secondary/40',
}

function Dots({ days }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 gap-1">
      {days.map((day) => (
        <span key={day.date} className={cn('size-2.5 rounded-full', DOT[day.state])} />
      ))}
    </span>
  )
}

function rowText(row) {
  const taken = row.days.filter((day) => day.state === 'taken').map((day) => formatWeekday(day.date))
  const kind = row.item.kind === 'medicamento' ? ', remédio' : ''
  if (!row.due) return `${row.item.name}${kind}: nenhum dia previsto até hoje.`
  return `${row.item.name}${kind}: ${row.done} de ${row.due} ${row.due === 1 ? 'dia previsto' : 'dias previstos'}${taken.length ? `, tomou ${taken.join(', ')}` : ''}.`
}

function asNeededText(entries) {
  const used = entries.filter((entry) => entry.count > 0)
  if (!used.length) return 'Se precisar: nenhum nesta semana.'
  return `Se precisar: ${used.map((entry) => `${entry.item.name} ${entry.count}×`).join(' · ')}.`
}

// Personal, no Resumo do aluno: a semana dos suplementos e remédios (segunda a domingo), só leitura. Lê a
// lista de itens e stats/supplements (as regras abrem com vínculo ativo).
export function StudentSupplements({ alunoId, first, today }) {
  const items = useSupplements(alunoId)
  const stats = useSupplementStats(alunoId)

  let body
  if ((items.isPending && items.fetchStatus !== 'idle') || (stats.isPending && stats.fetchStatus !== 'idle')) body = <LoadingLine>Carregando os suplementos</LoadingLine>
  else if (items.isError || stats.isError) {
    const failed = items.isError ? items : stats
    body = <ErrorBlock message={errorMessage(failed.error)} onRetry={() => failed.refetch()} />
  } else if (!items.data?.some((item) => item.active)) {
    body = <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">{first} não tem suplemento nem remédio ativo no app.</p>
  } else {
    const week = weekAdherence(items.data, stats.data, today)
    body = (
      <div className="jf-surface rounded-3xl p-5">
        {week.due ? (
          <p className="flex items-baseline gap-3">
            <span className="jf-num text-[2.25rem] leading-none">{week.pct}%</span>
            <span className="text-[14px] text-muted-foreground">
              {week.done} de {week.due} {week.due === 1 ? 'previsto' : 'previstos'} até hoje
            </span>
          </p>
        ) : (
          <p className="text-[15px] text-muted-foreground">Nenhum dia previsto para julgar ainda nesta semana.</p>
        )}
        {week.rows.length > 0 && (
          <ul className="mt-4 divide-y divide-border/70 border-t border-border/70">
            {week.rows.map((row) => (
              <li key={row.item.id} className="flex min-h-12 items-center gap-3 py-2">
                <span className="sr-only">{rowText(row)}</span>
                <span aria-hidden="true" className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{row.item.name}</span>
                  {row.item.kind === 'medicamento' && <span className="block text-[12px] leading-tight text-muted-foreground">Remédio</span>}
                </span>
                <Dots days={row.days} />
                <span aria-hidden="true" className="jf-num w-9 shrink-0 text-right text-[17px]">
                  {row.due ? (
                    <>
                      {row.done}
                      <span className="text-muted-foreground">/{row.due}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p aria-hidden="true" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-primary" />
            tomado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-secondary-foreground/35" />
            não tomado
          </span>
          <span>seg a dom</span>
        </p>
        {week.asNeeded.length > 0 && <p className="mt-3 border-t border-border/70 pt-3 text-[13px] text-muted-foreground">{asNeededText(week.asNeeded)}</p>}
      </div>
    )
  }

  return (
    <section aria-labelledby="suplementos-heading" className="mt-10">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="suplementos-heading" className="jf-display text-[1.75rem]">
          Suplementos e remédios
        </h2>
        <p className="shrink-0 text-[13px] text-muted-foreground">Esta semana</p>
      </div>
      {body}
    </section>
  )
}
