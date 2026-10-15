import { useId, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Check, Wand2 } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { Chip } from '@/components/Chip'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { Stepper } from '@/components/Stepper'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { getStudentLink } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
import { formatKcal } from '@/lib/food/format'
import { ACTIVITIES, GOALS, LIMITS, SEXES, buildProfile, macroKcal, profileProblem, setByLabel, suggestNutritionTargets } from '@/lib/food/targets'
import { formatKgValue } from '@/lib/food/weight'
import { formatDayMonth } from '@/lib/training/dates'
import { firstName } from '@/lib/utils'
import { useSaveProfile } from './actions'
import { useBodyStats, useNutritionProfile } from './queries'
import { DISCLAIMER } from './shared'

const DEFAULT_TARGETS = { targetKcal: 2000, targetProteinG: 120, targetCarbsG: 230, targetFatG: 65, targetFiberG: 25, targetWaterMl: 2500 }

function ChipGroup({ label, options, value, onChange, className }) {
  return (
    <fieldset className={className}>
      <legend className="text-sm font-medium text-secondary-foreground">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <Chip key={option.id} pressed={value === option.id} onClick={() => onChange(value === option.id ? null : option.id)}>
            {option.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  )
}

const NUMBER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, useGrouping: false })

// Número digitado uma vez (ano, altura, peso): campo largo com a unidade dentro, sem os botões − e +.
function NumberField({ id, label, value, onChange, suffix, placeholder, decimal = false, hint, maxLength }) {
  const [draft, setDraft] = useState(null)
  const shown = draft ?? (value == null ? '' : NUMBER.format(value))
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium text-secondary-foreground">
        {label}
      </label>
      <div className="relative mt-2">
        <input
          id={id}
          inputMode={decimal ? 'decimal' : 'numeric'}
          autoComplete="off"
          enterKeyHint="next"
          placeholder={placeholder}
          maxLength={maxLength}
          value={shown}
          aria-describedby={hint ? `${id}-dica` : undefined}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setDraft(event.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, ''))}
          onBlur={() => {
            if (draft != null) {
              const number = Number(draft.replace(',', '.'))
              onChange(draft.trim() && Number.isFinite(number) ? number : null)
            }
            setDraft(null)
          }}
          className="jf-num h-14 w-full rounded-2xl bg-background pl-4 pr-12 text-[1.5rem] leading-none text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input))] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary))] focus-visible:outline-none"
        />
        {suffix && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{suffix}</span>}
      </div>
      {hint && (
        <p id={`${id}-dica`} className="mt-1.5 text-[13px] leading-snug text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}

function initialForm(profile, lastWeight) {
  return {
    sex: profile?.sex ?? null,
    birthYear: profile?.birthYear ?? null,
    heightCm: profile?.heightCm ?? null,
    activity: profile?.activity ?? null,
    goal: profile?.goal ?? 'manter',
    targetWeightKg: profile?.targetWeightKg ?? null,
    weightKg: lastWeight ?? null,
    targetKcal: profile?.targetKcal ?? DEFAULT_TARGETS.targetKcal,
    targetProteinG: profile?.targetProteinG ?? DEFAULT_TARGETS.targetProteinG,
    targetCarbsG: profile?.targetCarbsG ?? DEFAULT_TARGETS.targetCarbsG,
    targetFatG: profile?.targetFatG ?? DEFAULT_TARGETS.targetFatG,
    targetFiberG: profile?.targetFiberG ?? DEFAULT_TARGETS.targetFiberG,
    targetWaterMl: profile?.targetWaterMl ?? DEFAULT_TARGETS.targetWaterMl,
  }
}

function GoalsForm({ ownerUid, profile, body, isCoach, studentName, onSaved }) {
  const { user, profile: me } = useAuth()
  const save = useSaveProfile(ownerUid)
  const formId = useId()
  const last = body?.last ?? null
  const [form, setForm] = useState(() => initialForm(profile, last?.weightKg))
  const [error, setError] = useState(null)
  const [hint, setHint] = useState(null)
  const [pending, setPending] = useState(false)
  const set = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }))

  function suggest() {
    const result = suggestNutritionTargets({ ...form })
    if (result.error) {
      setHint(null)
      setError(result.error)
      return
    }
    setError(null)
    setForm((prev) => ({ ...prev, ...result }))
    setHint('Metas sugeridas pelo perfil. Ajuste o que quiser antes de salvar.')
  }

  async function submit(event) {
    event.preventDefault()
    const problem = profileProblem(form)
    setError(problem)
    if (problem) return
    setPending(true)
    try {
      await save(buildProfile(form, { uid: user.uid, name: me?.name ?? '' }))
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
      setPending(false)
    }
  }

  const sum = macroKcal(form)
  const gap = sum - form.targetKcal
  const who = isCoach ? firstName(studentName) : null

  return (
    <form id={formId} onSubmit={submit} noValidate>
      <section aria-labelledby={`${formId}-perfil`} className="jf-surface rounded-3xl p-5">
        <h2 id={`${formId}-perfil`} className="jf-display text-[1.75rem]">
          Perfil
        </h2>
        <p className="mt-1 text-[14px] text-muted-foreground">Para sugerir as metas. Nada aqui aparece para outras pessoas.</p>
        <ChipGroup className="mt-4" label="Sexo" options={SEXES} value={form.sex} onChange={set('sex')} />
        <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-4">
          <NumberField id={`${formId}-ano`} label="Ano de nascimento" placeholder="ex.: 1995" maxLength={4} value={form.birthYear} onChange={set('birthYear')} />
          <NumberField id={`${formId}-altura`} label="Altura" placeholder="ex.: 175" maxLength={3} suffix="cm" value={form.heightCm} onChange={set('heightCm')} />
          <NumberField
            id={`${formId}-peso`}
            label="Peso atual"
            placeholder="ex.: 80"
            decimal
            maxLength={5}
            suffix="kg"
            value={form.weightKg}
            onChange={set('weightKg')}
            hint={last ? `Último registro: ${formatKgValue(last.weightKg)} kg, ${formatDayMonth(last.date)}` : 'Só para o cálculo'}
          />
          <NumberField id={`${formId}-desejado`} label="Peso desejado" placeholder="opcional" decimal maxLength={5} suffix="kg" value={form.targetWeightKg} onChange={set('targetWeightKg')} />
        </div>
        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-secondary-foreground">Atividade</legend>
          <div className="mt-2 grid gap-2">
            {ACTIVITIES.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={form.activity === option.id}
                onClick={() => set('activity')(form.activity === option.id ? null : option.id)}
                className={
                  form.activity === option.id
                    ? 'jf-press flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-primary px-4 py-2 text-left text-primary-foreground'
                    : 'jf-press flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-2 text-left text-secondary-foreground hover:bg-secondary/70'
                }
              >
                <span className="font-semibold">{option.label}</span>
                <span className={form.activity === option.id ? 'text-[13px] text-primary-foreground/80' : 'text-[13px] text-muted-foreground'}>{option.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <ChipGroup className="mt-5" label="Objetivo" options={GOALS} value={form.goal} onChange={(value) => set('goal')(value ?? form.goal)} />
        <Button type="button" variant="secondary" className="mt-6 w-full" onClick={suggest}>
          <Wand2 />
          Sugerir metas pelo perfil
        </Button>
        {hint && (
          <p role="status" className="mt-3 text-[14px] text-secondary-foreground">
            {hint}
          </p>
        )}
      </section>

      <section aria-labelledby={`${formId}-metas`} className="jf-surface mt-4 rounded-3xl p-5">
        <h2 id={`${formId}-metas`} className="jf-display text-[1.75rem]">
          Metas do dia{who ? ` de ${who}` : ''}
        </h2>
        <Stepper className="mt-4" label="Calorias" value={form.targetKcal} onChange={set('targetKcal')} min={LIMITS.targetKcal[0]} max={LIMITS.targetKcal[1]} step={50} suffix="kcal" />
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Stepper label="Proteína" value={form.targetProteinG} onChange={set('targetProteinG')} max={LIMITS.targetProteinG[1]} step={5} suffix="g" />
          <Stepper label="Carbo" value={form.targetCarbsG} onChange={set('targetCarbsG')} max={LIMITS.targetCarbsG[1]} step={5} suffix="g" />
          <Stepper label="Gordura" value={form.targetFatG} onChange={set('targetFatG')} max={LIMITS.targetFatG[1]} step={5} suffix="g" />
          <Stepper label="Fibra" value={form.targetFiberG} onChange={set('targetFiberG')} max={LIMITS.targetFiberG[1]} step={1} suffix="g" />
        </div>
        <p className="mt-3 text-[13px] text-muted-foreground">
          Os macros somam <span className="jf-num text-[15px] text-foreground">{formatKcal(sum)}</span> kcal
          {Math.abs(gap) >= 100 ? ` (${gap > 0 ? '+' : '−'}${formatKcal(Math.abs(gap))} da meta de calorias)` : ', batendo com a meta'}.
        </p>
        <Stepper className="mt-4" label="Água" value={form.targetWaterMl} onChange={set('targetWaterMl')} max={LIMITS.targetWaterMl[1]} step={250} suffix="ml" />
      </section>

      <div className="mt-4">
        <ErrorLine>{error}</ErrorLine>
      </div>
      <p className="mt-4 text-center text-[13px] text-muted-foreground">{DISCLAIMER}</p>

      <CtaBar>
        <Button type="submit" form={formId} size="lg" className="h-14 w-full rounded-2xl text-base" disabled={pending}>
          {pending ? <Spinner className="size-[18px] text-primary-foreground" /> : <Check />}
          {isCoach ? `Salvar a meta de ${who}` : 'Salvar metas'}
        </Button>
      </CtaBar>
    </form>
  )
}

// /comida/metas — perfil com sugestão automática e metas do dia. Com ?aluno=<uid>, o personal define a
// meta do aluno (as regras exigem vínculo ativo; quem salva assina "Meta definida por ...").
export function GoalsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const alunoId = params.get('aluno')
  const ownerUid = alunoId ?? user.uid
  const link = useQuery({ queryKey: ['student', user.uid, alunoId], queryFn: () => getStudentLink(user.uid, alunoId), enabled: Boolean(alunoId) })
  const active = !alunoId || link.data?.status === 'active'
  const profile = useNutritionProfile(ownerUid, { enabled: active })
  const body = useBodyStats(ownerUid, { enabled: active })
  const back = alunoId ? { to: `/alunos/${alunoId}`, label: 'Aluno' } : { to: '/comida', label: 'Comida' }
  const studentName = link.data?.alunoName

  let content
  if (alunoId && link.isPending) content = <LoadingLine>Abrindo o aluno</LoadingLine>
  else if (alunoId && (link.isError || !link.data)) content = <ErrorBlock message={link.isError ? errorMessage(link.error) : 'Esse aluno não está mais na sua lista.'} />
  else if (!active) content = <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">Com o acompanhamento pausado, a meta fica fechada para você. Retome para definir.</p>
  else if (profile.isPending || (body.isPending && body.fetchStatus !== 'idle')) content = <LoadingLine>Carregando a meta</LoadingLine>
  else if (profile.isError) content = <ErrorBlock message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />
  else {
    content = (
      <GoalsForm
        // O cache do aparelho chega primeiro e o servidor logo depois: se a meta mudou (o personal ajustou),
        // o formulário recomeça com ela, e salvar nunca desfaz o que o outro definiu.
        key={JSON.stringify(profile.data ?? null)}
        ownerUid={ownerUid}
        profile={profile.data}
        body={body.data}
        isCoach={Boolean(alunoId)}
        studentName={studentName}
        onSaved={() => navigate(back.to, { replace: true })}
      />
    )
  }

  const setBy = setByLabel(profile.data, user.uid)
  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>
      <header className="mb-5 mt-3">
        <h1 className="jf-display text-[2.75rem] leading-[0.95]">{alunoId ? `Meta de ${firstName(studentName) || 'aluno'}` : 'Metas'}</h1>
        <p className="mt-2 text-muted-foreground">{setBy ?? 'Nenhuma meta definida ainda.'}</p>
      </header>
      {content}
    </>
  )
}
