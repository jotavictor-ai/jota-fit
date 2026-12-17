import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useSkillProgress, useSkillsCatalog } from '@/features/skills/queries'
import { errorMessage } from '@/lib/errors'
import { useExplorerEntry } from '@/lib/explorer/queries'
import { withTestStart } from '@/lib/skills/ladder'
import { READY_PLANS, buildPlanProgram } from '@/lib/plans/plans'
import { BLOCK_META, TRAINING_BLOCKS } from '@/lib/program/blocks'
import { newProgramId, saveProgram } from '@/lib/program/programs'
import { settleWrite } from '@/lib/writes'
import { cn } from '@/lib/utils'
import { trainingKeys, useCatalog } from './queries'

// Seletor de plano pronto em 2 toques:
// 1. Quantos dias por semana você treina? (3 dias, 4 dias, 5 a 6 dias)
// 2. Usar este plano (cria programa do próprio usuário com plan e block).
export function PlanPicker({ uid, author, currentPlanId = null, onApplied, heading = 'Monte o seu treino', headingId, prompt = 'Quantos dias por semana você treina?', inSheet = false }) {
  const queryClient = useQueryClient()
  const catalog = useCatalog()
  const skills = useSkillsCatalog()
  const progress = useSkillProgress(uid)
  const testStart = useExplorerEntry(uid).data?.quiz?.start ?? null
  const [selectedId, setSelectedId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const selected = READY_PLANS.find((plan) => plan.id === selectedId) ?? null
  const loadingData = catalog.isPending || skills.isPending
  const dataError = catalog.error ?? skills.error

  async function applyPlan() {
    if (!selected || saving || !catalog.data || !skills.data) return
    setSaving(true)
    setError(null)
    try {
      const program = buildPlanProgram(selected.id, {
        exercisesById: catalog.data.byId,
        skillsCatalog: skills.data,
        skillProgress: withTestStart(progress.data ?? { skills: {} }, testStart),
      })
      const programId = newProgramId(uid)
      const { clean, commit } = saveProgram({ ownerUid: uid, programId, program, isNew: true, author })
      await settleWrite(commit, {
        onLateError: () => {
          queryClient.invalidateQueries({ queryKey: trainingKeys.active(uid) })
        },
      })
      const created = { id: programId, ...clean, createdBy: author.uid, createdByName: author.name }
      queryClient.setQueryData(trainingKeys.program(uid, programId), created)
      queryClient.setQueryData(trainingKeys.active(uid), created)
      queryClient.invalidateQueries({ queryKey: trainingKeys.active(uid) })
      onApplied?.(created)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={cn(!inSheet && 'jf-surface rounded-3xl p-4 sm:p-5')}>
      {inSheet ? (
        <p className="text-sm font-semibold text-foreground">{prompt}</p>
      ) : (
        <>
          <h2 id={headingId} className="jf-display text-[1.625rem] leading-none">{heading}</h2>
          <p className="mt-1.5 text-[13.5px] leading-snug text-muted-foreground">
            {prompt} Cada treino junta 4 blocos: Skill e Core na calistenia, Força e Músculo na academia.
          </p>
        </>
      )}

      <div role="group" aria-label="Dias por semana" className={cn('grid grid-cols-3 gap-2', inSheet ? 'mt-3' : 'mt-3.5')}>
        {READY_PLANS.map((plan) => {
          const active = plan.id === selectedId
          const isCurrent = plan.id === currentPlanId
          return (
            <button
              key={plan.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setSelectedId(plan.id)
                setError(null)
              }}
              className={cn(
                'jf-press flex min-h-14 flex-col items-center justify-center rounded-2xl px-2 py-2.5 text-center',
                active
                  ? 'bg-primary text-primary-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.25)]'
                  : 'bg-secondary text-secondary-foreground hover:bg-secondary/75',
              )}
            >
              <span className="jf-display text-[1.35rem] leading-none">{plan.frequencyLabel}</span>
              <span className={cn('mt-1 text-[12px] leading-tight', active ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                {isCurrent ? 'Atual' : plan.daysPerWeek === 3 ? 'Corpo inteiro' : plan.daysPerWeek === 4 ? 'Sup e inf' : 'Push, Pull'}
              </span>
            </button>
          )
        })}
      </div>

      {selected && (
        <div className="mt-4 border-t border-border/70 pt-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="jf-display text-[1.45rem] leading-none">{selected.title}</h3>
            <span className="text-[13px] font-semibold text-primary">
              {selected.days.length} {selected.days.length === 1 ? 'treino' : 'treinos'} na rotação
            </span>
          </div>
          <p className="mt-1 text-[13.5px] leading-snug text-secondary-foreground">{selected.summary}</p>

          <p className="mt-2 text-[12.5px] text-muted-foreground">
            {selected.days.map((day) => day.name).join(' · ')}
          </p>

          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-border/70 pt-3 text-[12.5px]">
            {TRAINING_BLOCKS.map((id) => {
              const meta = BLOCK_META[id]
              return (
                <div key={id} className="min-w-0">
                  <dt className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-semibold text-foreground">
                    <span>{meta.label}</span>
                    <span className={cn('text-[11px] font-medium', meta.tone === 'calisthenics' ? 'text-primary' : 'text-muted-foreground')}>
                      {meta.badge}
                    </span>
                  </dt>
                  <dd className="mt-0.5 leading-snug text-muted-foreground">{meta.description}</dd>
                </div>
              )
            })}
          </dl>

          {dataError && (
            <div className="mt-3.5">
              <ErrorLine>{errorMessage(dataError)}</ErrorLine>
            </div>
          )}
          {error && (
            <div className="mt-3.5">
              <ErrorLine>{error}</ErrorLine>
            </div>
          )}

          <Button
            size="lg"
            className="mt-4 h-12 w-full text-base"
            disabled={saving || loadingData || Boolean(dataError)}
            onClick={applyPlan}
          >
            {saving || loadingData ? <Spinner className="size-[18px] text-primary-foreground" /> : <Check />}
            {saving ? 'Montando seu plano' : loadingData ? 'Carregando catálogo' : 'Usar este plano'}
          </Button>
          <p className="mt-2 text-center text-[12.5px] text-muted-foreground">
            Depois você pode editar qualquer dia, exercício ou carga.
          </p>
        </div>
      )}
    </div>
  )
}

export function PlanPickerSheet({ open, onClose, uid, author, currentPlanId = null, onApplied }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Trocar plano"
      subtitle="Cada treino junta 4 blocos: Skill e Core na calistenia, Força e Músculo na academia."
    >
      <PlanPicker
        uid={uid}
        author={author}
        currentPlanId={currentPlanId}
        inSheet
        onApplied={(program) => {
          onClose()
          onApplied?.(program)
        }}
      />
    </Sheet>
  )
}
