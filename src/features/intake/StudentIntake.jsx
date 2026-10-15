import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { errorMessage } from '@/lib/errors'
import { dayMonth } from '@/lib/utils'
import { IntakeRows } from './IntakeRows'
import { useIntake } from './queries'

// Personal, no Resumo do aluno: a ficha que ele respondeu (objetivo, experiência, rotina, local, limitações em
// destaque, corpo e alimentação), para ler antes de montar o programa. Só com vínculo ativo (as regras).
export function StudentIntake({ alunoId, first }) {
  const intake = useIntake(alunoId)

  let body
  if (intake.isPending && intake.fetchStatus !== 'idle') body = <LoadingLine>Carregando a ficha</LoadingLine>
  else if (intake.isError) body = <ErrorBlock message={errorMessage(intake.error)} onRetry={() => intake.refetch()} />
  else if (!intake.data) {
    body = (
      <div className="jf-surface rounded-3xl p-5">
        <span className="inline-flex h-7 items-center rounded-full bg-primary/[0.14] px-2.5 text-[13px] font-semibold text-primary">Ficha pendente</span>
        <p className="mt-2.5 max-w-[60ch] text-[15px] text-muted-foreground">
          {first} ainda não respondeu. O pedido aparece no Hoje do app e leva menos de 2 minutos.
        </p>
      </div>
    )
  } else {
    body = <IntakeRows intake={intake.data} compact />
  }

  return (
    <section aria-labelledby="ficha-heading" className="mb-10">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="ficha-heading" className="jf-display text-[1.75rem]">
          Ficha
        </h2>
        {intake.data && <p className="text-[13px] text-muted-foreground">Atualizada em {dayMonth(intake.data.updatedAtMs) || 'hoje'}</p>}
      </div>
      {body}
    </section>
  )
}
