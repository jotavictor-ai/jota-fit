import { useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Chip } from '@/components/Chip'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { EQUIPMENT, GROUP_NAMES, TRACKING } from '@/lib/catalog/muscles'
import { errorMessage } from '@/lib/errors'
import { OWN_NAME_MAX, validateOwnExercise } from '@/lib/exercise-model'
import { createOwnExercise } from '@/lib/exercises'
import { settleWrite } from '@/lib/writes'
import { trainingKeys } from './queries'

function ChipGroup({ label, options, value, onChange }) {
  return (
    <fieldset className="mt-5">
      <legend className="text-sm font-medium text-secondary-foreground">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([optionValue, optionLabel]) => (
          <Chip key={optionValue} pressed={value === optionValue} onClick={() => onChange(optionValue)}>
            {optionLabel}
          </Chip>
        ))}
      </div>
    </fieldset>
  )
}

// Exercício que não está no catálogo (a máquina da academia, uma variação): vira item da biblioteca do dono.
// Montada só enquanto aberta: cada abertura começa do zero.
export function CreateExerciseSheet({ initialName = '', initialGroup = null, onClose, onCreated }) {
  const { user, role } = useAuth()
  const queryClient = useQueryClient()
  const formId = useId()
  const [name, setName] = useState(initialName)
  const [group, setGroup] = useState(initialGroup)
  const [equipment, setEquipment] = useState(null)
  const [tracking, setTracking] = useState('weight_reps')
  const [steps, setSteps] = useState('')
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const problem =
      validateOwnExercise({ name }) ?? (!group ? 'Escolha o grupo.' : null) ?? (!equipment ? 'Escolha o equipamento.' : null)
    setError(problem)
    if (problem) return
    setPending(true)
    const { exercise, commit } = createOwnExercise(user.uid, { name, group, equipment, tracking, steps })
    try {
      // Offline fica na fila do aparelho e aparece na biblioteca do mesmo jeito.
      await settleWrite(commit, {
        onLateError: () => queryClient.invalidateQueries({ queryKey: trainingKeys.own(user.uid) }),
      })
      const created = { ...exercise, custom: true }
      queryClient.setQueryData(trainingKeys.own(user.uid), (old) => [created, ...(old ?? [])])
      onCreated(created)
    } catch (err) {
      setError(errorMessage(err))
      setPending(false)
    }
  }

  const subtitle =
    role === 'personal' ? 'Fica na sua biblioteca. No programa do aluno, vai junto com o exercício.' : 'Fica na sua biblioteca.'

  return (
    <Sheet
      open
      onClose={onClose}
      title="Exercício próprio"
      subtitle={subtitle}
      footer={
        <div className="flex gap-2 pb-1">
          <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} className="flex-1" disabled={pending}>
            {pending && <Spinner className="size-[18px] text-primary-foreground" />}
            Criar exercício
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate>
        <label htmlFor={`${formId}-nome`} className="block text-sm font-medium text-secondary-foreground">
          Nome
        </label>
        <Input
          id={`${formId}-nome`}
          className="mt-2"
          autoCapitalize="sentences"
          maxLength={OWN_NAME_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${formId}-erro` : undefined}
          disabled={pending}
        />
        <ChipGroup label="Grupo" options={GROUP_NAMES.map((value) => [value, value])} value={group} onChange={setGroup} />
        <ChipGroup label="Equipamento" options={EQUIPMENT.map((value) => [value, value])} value={equipment} onChange={setEquipment} />
        <ChipGroup label="Como registra" options={Object.entries(TRACKING)} value={tracking} onChange={setTracking} />
        <label htmlFor={`${formId}-passos`} className="mt-5 block text-sm font-medium text-secondary-foreground">
          Como fazer <span className="font-normal text-muted-foreground">(opcional, um passo por linha)</span>
        </label>
        <textarea
          id={`${formId}-passos`}
          rows={3}
          value={steps}
          onChange={(event) => setSteps(event.target.value)}
          disabled={pending}
          className="mt-2 w-full resize-y rounded-xl bg-background px-4 py-3 text-base text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input))] placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary))] focus-visible:outline-none"
        />
        <div className="mt-3">
          <ErrorLine id={`${formId}-erro`}>{error}</ErrorLine>
        </div>
      </form>
    </Sheet>
  )
}
