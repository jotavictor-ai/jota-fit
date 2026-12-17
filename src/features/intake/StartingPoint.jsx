import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, ChevronLeft, Dumbbell, Library } from 'lucide-react'
import { OnboardingSummary } from '@/components/onboarding/OnboardingSummary'
import { CtaBar } from '@/components/CtaBar'
import { ErrorLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { useSaveProfile } from '@/features/food/actions'
import { foodKeys, useNutritionProfile } from '@/features/food/queries'
import { errorMessage } from '@/lib/errors'
import { formatGrams, formatKcal, formatWater } from '@/lib/food/format'
import { getNutritionProfileFresh } from '@/lib/food/store'
import { GOALS as NUTRITION_GOALS, buildProfile, setByLabel } from '@/lib/food/targets'
import { formatKgValue } from '@/lib/food/weight'
import { suggestTargets } from '@/lib/intake/model'
import { resolveSavedPlacement } from '@/lib/intake/quiz'
import { dayMonth } from '@/lib/utils'
import { IntakeRows } from './IntakeRows'
import { PlacementSummaryCard } from './QuizResult'

function TargetNumber({ label, value, unit }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="mt-1 text-[12px] leading-tight text-muted-foreground">{label}</dt>
      <dd className="flex items-baseline gap-0.5">
        <span className="jf-num text-[1.375rem] leading-none text-foreground">{value}</span>
        {unit && <span className="text-[12px] text-muted-foreground">{unit}</span>}
      </dd>
    </div>
  )
}

// Metas da dieta pela ficha (mesma conta da tela de metas), só para quem ainda não tem meta. Aceitar grava
// nutrition/profile como a tela de metas grava (quem aceitou assina); o personal ajusta depois.
function TargetsCard({ uid, intake, coach }) {
  const { profile: me } = useAuth()
  const queryClient = useQueryClient()
  const nutrition = useNutritionProfile(uid)
  const save = useSaveProfile(uid)
  const suggestion = useMemo(() => suggestTargets(intake), [intake])
  const [state, setState] = useState('idle') // idle | saving | saved | later | taken
  const [error, setError] = useState(null)

  if (state === 'taken') {
    return (
      <p className="jf-surface rounded-3xl px-5 py-4 text-[15px] text-muted-foreground">
        {setByLabel(nutrition.data, uid) ?? 'Já existe uma meta de dieta'}. Ela continua valendo e está em{' '}
        <Link to="/comida/metas" className="font-semibold text-primary underline-offset-4 hover:underline">
          Nutrição, Metas
        </Link>
        .
      </p>
    )
  }
  if (suggestion.error || nutrition.isPending || nutrition.isError) return null
  if (nutrition.data && state !== 'saved') return null
  const form = suggestion.form
  const goal = NUTRITION_GOALS.find((item) => item.id === form.goal)?.label.toLowerCase()
  const later = coach ? `${coach} pode ajustar depois.` : 'Dá para ajustar em Nutrição, Metas.'

  if (state === 'later') {
    return (
      <p className="jf-surface rounded-3xl px-5 py-4 text-[15px] text-muted-foreground">
        Sem meta por enquanto. Dá para definir quando quiser, em{' '}
        <Link to="/comida/metas" className="font-semibold text-primary underline-offset-4 hover:underline">
          Nutrição, Metas
        </Link>
        .
      </p>
    )
  }

  async function accept() {
    setState('saving')
    setError(null)
    try {
      // O cache disse "sem meta", mas o personal pode ter definido agora: com rede, o servidor confirma antes.
      // Sem rede e sem cópia (undefined), grava: é o que o app faz com qualquer meta offline.
      const current = await getNutritionProfileFresh(uid).catch(() => undefined)
      if (current) {
        queryClient.setQueryData(foodKeys.profile(uid), current)
        setState('taken')
        return
      }
      await save(buildProfile(form, { uid, name: me?.name ?? '' }))
      setState('saved')
    } catch (err) {
      setError(errorMessage(err))
      setState('idle')
    }
  }

  return (
    <section aria-labelledby="metas-sugeridas" className="jf-surface rounded-3xl p-5">
      <h2 id="metas-sugeridas" className="text-[15px] font-semibold">
        {state === 'saved' ? 'Metas da dieta salvas' : 'Metas sugeridas para a dieta'}
      </h2>
      <p className="mt-3 flex items-baseline gap-1.5">
        <span className="jf-num text-[2.75rem] leading-none">{formatKcal(form.targetKcal)}</span>
        <span className="text-[15px] text-muted-foreground">kcal por dia</span>
      </p>
      <dl className="mt-4 grid grid-cols-4 gap-2 border-t border-border/70 pt-4">
        <TargetNumber label="Proteína" value={formatGrams(form.targetProteinG)} unit="g" />
        <TargetNumber label="Carbo" value={formatGrams(form.targetCarbsG)} unit="g" />
        <TargetNumber label="Gordura" value={formatGrams(form.targetFatG)} unit="g" />
        <TargetNumber label="Água" value={formatWater(form.targetWaterMl).replace(/ (L|ml)$/, '')} unit={formatWater(form.targetWaterMl).endsWith('L') ? 'L' : 'ml'} />
      </dl>
      {state === 'saved' ? (
        <p className="mt-4 flex items-start gap-2 text-[14px] text-secondary-foreground">
          <Check className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.5} aria-hidden="true" />
          <span>
            Valem a partir de hoje na Nutrição. {later}
          </span>
        </p>
      ) : (
        <>
          <p className="mt-4 text-[14px] leading-snug text-muted-foreground">
            Pelo seu peso, altura, idade e rotina, para {goal}. {later}
          </p>
          <div className="mt-3">
            <ErrorLine>{error}</ErrorLine>
          </div>
          <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
            <Button onClick={accept} disabled={state === 'saving'}>
              {state === 'saving' ? <Spinner className="size-[18px] text-primary-foreground" /> : <Check />}
              Aceitar metas
            </Button>
            <Button variant="ghost" onClick={() => setState('later')} disabled={state === 'saving'}>
              Agora não
            </Button>
          </div>
        </>
      )}
    </section>
  )
}

// Sem personal e sem treino: dá para montar a semana ou conhecer a biblioteca.
function NextStep() {
  return (
    <section aria-labelledby="proximo-passo" className="mt-6">
      <h2 id="proximo-passo" className="text-lg font-semibold">Por onde quer começar?</h2>
      <div className="mt-3 grid gap-2">
        <Button asChild variant="secondary">
          <Link to="/treino/novo" replace><Dumbbell />Montar meu treino</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/treino/biblioteca" replace><Library />Explorar a biblioteca</Link>
        </Button>
      </div>
    </section>
  )
}

// O que ainda está só no aparelho (sem internet) e o peso de partida no gráfico. Cada frase troca quando a
// gravação chega ao servidor.
function syncLines({ savedStatus, weightStatus, intake }) {
  const kg = `${formatKgValue(intake.weightKg)} kg`
  const lines = []
  if (savedStatus === 'queued') lines.push('Sem internet agora: a ficha ficou guardada no aparelho e sobe sozinha quando a rede voltar.')
  if (weightStatus === 'saved') lines.push(`Peso de hoje no gráfico: ${kg}.`)
  if (weightStatus === 'queued') lines.push(`Peso de hoje guardado no aparelho (${kg}). Ele aparece no gráfico quando a internet voltar.`)
  if (weightStatus === 'failed') lines.push('Sem conexão para pôr o peso no gráfico agora. Registre no Hoje quando puder.')
  return lines
}

// "Seu ponto de partida" (fresh: acabou de responder) ou "Minha ficha" (já respondida). As linhas abrem a
// pergunta para editar. Fresh: metas sugeridas, próximo passo e o CTA fixo para seguir.
export function StartingPoint({ uid, intake, quiz = null, catalog = null, fresh, coach, needsTraining, weightStatus, savedStatus, exit, back }) {
  const lines = fresh ? syncLines({ savedStatus, weightStatus, intake }) : []
  const placement = useMemo(() => (quiz && catalog ? resolveSavedPlacement(catalog, quiz) : null), [quiz, catalog])
  const heading = fresh ? (placement?.ok ? 'Ficha pronta' : 'Seu ponto de partida') : 'Minha ficha'
  return (
    <div className="min-h-dvh">
      <main className="jf-safe-top mx-auto w-full max-w-[560px] px-5 pb-[calc(env(safe-area-inset-bottom,0px)+9rem)]">
        {back && (
          <Button asChild variant="ghost" size="sm" className="-ml-3 mt-2">
            <Link to={back.to}>
              <ChevronLeft />
              {back.label}
            </Link>
          </Button>
        )}
        <header className={fresh ? 'jf-onboard-in mb-5 mt-8' : 'mb-6 mt-3'}>
          <h1 className="jf-display text-[2.75rem] leading-[0.95]">{heading}</h1>
          <p className="mt-2 text-muted-foreground">
            {fresh
              ? coach
                ? `${coach} vê a sua ficha antes de montar o seu programa. Você pode editar as respostas no perfil.`
                : 'Você pode editar suas respostas no perfil.'
              : `Atualizada em ${dayMonth(intake.updatedAtMs) || 'hoje'}. Toque numa linha para editar.`}
          </p>
        </header>

        {fresh ? (
          <>
            <OnboardingSummary intake={intake} />
            {placement?.ok && <PlacementSummaryCard placement={placement} />}
            {needsTraining && <NextStep />}
            <details className="my-4">
              <summary className="min-h-11 cursor-pointer py-3 font-medium">Ver e editar respostas</summary>
              <IntakeRows intake={intake} editHref={(step) => `/ficha?editar=${step}`} />
            </details>
          </>
        ) : (
          <>
            {placement?.ok && (
              <div className="mb-4">
                <PlacementSummaryCard placement={placement} />
              </div>
            )}
            <IntakeRows intake={intake} editHref={(step) => `/ficha?editar=${step}`} />
          </>
        )}
        {lines.length > 0 && (
          <div role="status" className="mt-3 space-y-1 px-1 text-[14px] text-muted-foreground">
            {lines.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        )}

        <div className="mt-4 space-y-4">
          <TargetsCard uid={uid} intake={intake} coach={coach} />
        </div>
      </main>

      {fresh && (
        <CtaBar>
          <Button size="lg" className="mx-auto flex h-14 w-full max-w-[520px] rounded-2xl text-base" onClick={exit.go}>
            {exit.label} <ArrowRight />
          </Button>
        </CtaBar>
      )}
    </div>
  )
}
