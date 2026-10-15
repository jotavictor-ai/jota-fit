import { Info } from 'lucide-react'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'

// Peças dos relatórios (aluno em /progresso e personal em /alunos/:id).

// Card com título pequeno e, à direita, uma ação ou um número.
export function ReportCard({ id, title, aside, children, className }) {
  return (
    <section aria-labelledby={id} className={cn('jf-surface rounded-3xl p-5', className)}>
      <div className="mb-4 flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 id={id} className="text-[15px] font-semibold">
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

// Número grande em fonte display e o rótulo pequeno embaixo.
export function Stat({ value, unit, label, className }) {
  return (
    <div className={cn('flex min-w-0 flex-col-reverse', className)}>
      <dt className="mt-1.5 text-[13px] leading-tight text-muted-foreground">{label}</dt>
      <dd className="flex items-baseline gap-1">
        <span className="jf-num text-[2.25rem] leading-none text-foreground">{value}</span>
        {unit && <span className="text-[15px] text-muted-foreground">{unit}</span>}
      </dd>
    </div>
  )
}

// Sem dado no período: diz o que falta, sem número inventado.
export function EmptyReport({ title, children, action, className }) {
  return (
    <div className={cn('jf-surface rounded-3xl p-6', className)}>
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-[60ch] text-muted-foreground">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

// Nota discreta (ícone + texto), ex.: músculo esquecido, relatório incompleto.
export function ReportNote({ children, className }) {
  return (
    <p className={cn('flex items-start gap-2.5 rounded-2xl bg-secondary/60 px-4 py-3 text-[14px] text-secondary-foreground', className)}>
      <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={2} aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

// Carregando ou erro das leituras que a aba precisa; pronto, mostra o conteúdo.
export function Loaded({ queries, label, children }) {
  const failed = queries.find((query) => query.isError)
  if (failed) return <ErrorBlock message={errorMessage(failed.error)} onRetry={() => failed.refetch()} />
  if (queries.some((query) => query.isPending && query.fetchStatus !== 'idle')) return <LoadingLine>{label}</LoadingLine>
  return children
}
