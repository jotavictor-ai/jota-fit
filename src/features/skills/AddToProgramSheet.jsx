import { useNavigate } from 'react-router'
import { ChevronRight, Plus } from 'lucide-react'
import { BodyPair } from '@/components/BodyMap'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { DayStatsLine } from '@/features/training/display'
import { useActiveProgram } from '@/features/training/queries'
import { errorMessage } from '@/lib/errors'
import { daySummary } from '@/lib/program/model'
import { firstName } from '@/lib/utils'

function Body({ exercise, from, onClose }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const program = useActiveProgram(user.uid)
  const go = (to) => {
    onClose()
    navigate(to, { state: { from } })
  }

  if (program.isPending) return <LoadingLine>Abrindo seu treino</LoadingLine>
  if (program.isError) return <ErrorBlock message={errorMessage(program.error)} onRetry={() => program.refetch()} />

  const current = program.data
  if (!current) {
    return (
      <div className="pt-1">
        <p className="text-[15px] text-secondary-foreground">Você ainda não tem treino. Monte um com este exercício no primeiro dia.</p>
        <Button size="lg" className="mt-5 w-full" onClick={() => go(`/treino/novo?incluir=${encodeURIComponent(exercise.id)}`)}>
          <Plus />
          Montar treino com ele
        </Button>
      </div>
    )
  }
  // Treino montado pelo personal: quem montou edita (o editor recusaria).
  if (current.createdBy !== user.uid) {
    return (
      <p className="pt-1 text-[15px] text-secondary-foreground">
        Seu treino foi montado por {firstName(current.createdByName) || 'seu personal'}. Mostre esta progressão para quem montou incluir no dia certo.
      </p>
    )
  }
  const days = current.days ?? []
  return (
    <div className="pt-1">
      <p className="text-[15px] text-muted-foreground">Escolha o dia. O editor abre com ele já no fim do dia, para ajustar séries e salvar.</p>
      <ul className="mt-4 grid gap-2">
        {days.map((day) => {
          const summary = daySummary(day)
          const has = (day.items ?? []).some((item) => item.exerciseId === exercise.id)
          return (
            <li key={day.id}>
              <button
                type="button"
                onClick={() => go(`/treino/editar/${current.id}?dia=${encodeURIComponent(day.id)}&incluir=${encodeURIComponent(exercise.id)}`)}
                className="jf-surface-2 jf-press flex min-h-[4.5rem] w-full items-center gap-3 rounded-2xl py-3 pl-3 pr-2 text-left hover:bg-secondary focus-visible:outline-offset-2"
              >
                <BodyPair primary={summary.primary} secondary={summary.secondary} width={22} gap={2} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] font-semibold leading-snug">{day.name}</span>
                  {has ? <span className="block text-[13px] text-primary">Já tem este exercício</span> : <DayStatsLine summary={summary} />}
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
      {days.length === 0 && (
        <Button size="lg" className="mt-4 w-full" onClick={() => go(`/treino/editar/${current.id}?incluir=${encodeURIComponent(exercise.id)}`)}>
          Abrir o editor
        </Button>
      )}
    </div>
  )
}

// "Adicionar ao meu treino": escolhe o dia do programa ativo e abre o editor com o exercício já no dia (sem
// salvar sozinho: a pessoa ajusta e salva). Sem treino, monta um; treino do personal, explica.
export function AddToProgramSheet({ exercise, from, onClose }) {
  return (
    <Sheet open={Boolean(exercise)} onClose={onClose} title="Adicionar ao treino" subtitle={exercise?.name}>
      {exercise && <Body exercise={exercise} from={from} onClose={onClose} />}
    </Sheet>
  )
}
