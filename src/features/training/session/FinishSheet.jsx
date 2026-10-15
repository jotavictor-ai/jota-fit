import { useId, useState } from 'react'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Stepper } from '@/components/Stepper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { sessionProgress } from '@/lib/training/flow'
import { SESSION_LIMITS } from '@/lib/training/session'
import { plural } from '@/lib/utils'

// Conferir antes de concluir: o que ficou por fazer, a duração (ajustável: esqueceu de concluir, registro
// de outro dia) e uma observação. Montada só aberta: cada abertura começa do zero.
function Content({ session, mode, startedAt, pending, error, onConfirm, formId }) {
  const [minutes, setMinutes] = useState(() => {
    if (mode === 'edit') return session.durationSec != null ? Math.round(session.durationSec / 60) : null
    if (mode === 'retro') return null
    return Math.max(1, Math.round((Date.now() - startedAt) / 60_000))
  })
  const [note, setNote] = useState(session.note ?? '')
  const progress = sessionProgress(session.exercises)
  const missing = progress.total - progress.done
  const exercisesMissing = session.exercises.filter((exercise) => !exercise.skipped && exercise.sets.some((set) => !set.done)).length

  // Nada marcado não vira treino feito (não pinta o dia, não conta na semana nem gira a rotação).
  if (!hasDoneSet(session)) {
    return (
      <p className="rounded-2xl bg-secondary px-4 py-3 text-[15px] text-secondary-foreground">
        {mode === 'edit'
          ? 'Nenhuma série marcada. Para tirar este treino do histórico, use Excluir no resumo.'
          : 'Nenhuma série marcada ainda. Marque as séries feitas ou descarte o treino pelo menu.'}
      </p>
    )
  }

  return (
    <form
      id={formId}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        onConfirm({ durationSec: minutes == null ? null : minutes * 60, note })
      }}
    >
      {missing > 0 && mode !== 'edit' && (
        <p className="rounded-2xl bg-secondary px-4 py-3 text-[15px] text-secondary-foreground">
          Faltam {plural(missing, 'série', 'séries')} em {plural(exercisesMissing, 'exercício', 'exercícios')}. O que não foi marcado não entra no histórico.
        </p>
      )}
      <Stepper
        className="mt-4"
        label="Duração"
        value={minutes}
        optional={mode !== 'live'}
        min={mode === 'live' ? 1 : 0}
        max={SESSION_LIMITS.sessionSec / 60}
        step={5}
        suffix="min"
        hint={mode === 'retro' ? 'Opcional. Deixe em branco se não lembrar.' : 'Esqueceu de concluir na hora? Ajuste aqui.'}
        onChange={setMinutes}
      />
      <label htmlFor={`${formId}-nota`} className="mt-5 block text-sm font-medium text-secondary-foreground">
        Observação <span className="font-normal text-muted-foreground">(opcional)</span>
      </label>
      <Input
        id={`${formId}-nota`}
        className="mt-2"
        maxLength={SESSION_LIMITS.note}
        autoCapitalize="sentences"
        placeholder="Ex.: ombro incomodou no supino"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        disabled={pending}
      />
      <div className="mt-3">
        <ErrorLine>{error}</ErrorLine>
      </div>
    </form>
  )
}

const hasDoneSet = (session) => session.exercises.some((exercise) => exercise.sets.some((set) => set.done))

export function FinishSheet({ open, onClose, session, mode, startedAt, pending, error, onConfirm }) {
  const formId = useId()
  const title = mode === 'edit' ? 'Salvar alterações?' : `Concluir ${session.dayName}?`
  const canFinish = hasDoneSet(session)
  return (
    <Sheet
      open={open}
      onClose={pending ? () => {} : onClose}
      title={title}
      subtitle={!canFinish ? null : mode === 'edit' ? 'Histórico e recordes são recalculados.' : 'Grava no histórico, mesmo sem internet.'}
      footer={
        <Button type="submit" form={formId} size="lg" className="mb-1 h-14 w-full text-base" disabled={pending || !canFinish}>
          {pending && <Spinner className="size-5 text-primary-foreground" />}
          {mode === 'edit' ? 'Salvar alterações' : 'Concluir treino'}
        </Button>
      }
    >
      {open && <Content session={session} mode={mode} startedAt={startedAt} pending={pending} error={error} onConfirm={onConfirm} formId={formId} />}
    </Sheet>
  )
}
