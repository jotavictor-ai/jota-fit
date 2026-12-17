import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  Clock,
  Dumbbell,
  Flag,
  Flame,
  Footprints,
  MapPin,
  Ruler,
  Scale,
  Signal,
  Target,
  Timer,
  Utensils,
} from 'lucide-react'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import { parseAnswer } from '@/lib/explorer/placement'
import { AUTO_STEPS, OPTIONAL_STEPS, STEPS, STEP_KEYS, answerText, intakeProblem, saveDraft, skipStep, stepAnswer, stepProblem } from '@/lib/intake/model'
import {
  QUIZ_GOAL_STEP,
  QUIZ_QUESTION_STEPS,
  QUIZ_RESULT_STEP,
  buildFlowSteps,
  buildQuizRecord,
  computeIntakePlacement,
  emptyQuizDraft,
  isQuizQuestionStep,
  isQuizStep,
  nextFlowStep,
  previousFlowStep,
  progressMeta,
  questionForQuizStep,
  quizAnswerText,
  resolveSavedPlacement,
  saveQuizDraft,
  suggestQuizGoal,
} from '@/lib/intake/quiz'
import { cn } from '@/lib/utils'
import { QUESTIONS } from './copy'
import { StepBody } from './questions'
import { QuizGoalStep, QuizNumberStep } from './QuizStep'

// Escolha única: o chip fica ouro por um instante antes da próxima pergunta (dá para ver o que foi tocado).
const AUTO_DELAY_MS = 180
const STEP_ICONS = {
  objetivo: Target,
  experiencia: Signal,
  teste_flexoes: Flame,
  teste_barras: Dumbbell,
  teste_prancha: Timer,
  teste_agachamentos: Footprints,
  teste_meta: Flag,
  dias: CalendarDays,
  tempo: Clock,
  local: MapPin,
  limitacoes: Activity,
  sobre: Ruler,
  peso: Scale,
  alimentacao: Utensils,
}

function TopBar({ meta, wide, onBack, onLater, editing, onCancel }) {
  if (editing) {
    return (
      <header className="jf-safe-top sticky top-0 z-30 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-[560px] items-center gap-2 px-2">
          <Button variant="ghost" size="sm" className="px-3" onClick={onCancel}>
            <ChevronLeft />
            Ficha
          </Button>
          <p className="flex-1 pr-14 text-center text-[15px] font-semibold">Editar resposta</p>
        </div>
      </header>
    )
  }
  return (
    <header className="jf-safe-top sticky top-0 z-30 bg-background/95 backdrop-blur-md">
      <div className={cn('mx-auto flex h-14 w-full items-center gap-2 px-2', wide ? 'max-w-[780px]' : 'max-w-[560px]')}>
        {onBack ? (
          <Button variant="ghost" size="icon" aria-label="Pergunta anterior" onClick={onBack}>
            <ChevronLeft />
          </Button>
        ) : (
          <span aria-hidden="true" className="size-11 shrink-0" />
        )}
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div
            role="progressbar"
            aria-label="Progresso da ficha"
            aria-valuemin={1}
            aria-valuemax={meta.total}
            aria-valuenow={meta.index + 1}
            aria-valuetext={meta.valuetext}
            className="h-[3px] flex-1 overflow-hidden rounded-full bg-secondary"
          >
            <div className="jf-progress-fill h-full w-full rounded-full bg-primary" style={{ transform: `scaleX(${(meta.index + 1) / meta.total})` }} />
          </div>
          {meta.label && (
            <span aria-hidden="true" className="jf-num min-w-[2.25rem] shrink-0 text-right text-[15px] text-muted-foreground">
              {meta.label}
            </span>
          )}
        </div>
        <Button variant="ghost" size="sm" className="shrink-0 px-3 text-secondary-foreground" onClick={onLater}>
          Fazer depois
        </Button>
      </div>
    </header>
  )
}

function initialRawFor(step, quizState) {
  const question = questionForQuizStep(step)
  if (!question) return '0'
  const saved = quizState?.answers?.[question.key]
  return saved != null ? String(saved) : '0'
}

// Ficha em conversa: uma pergunta por tela, com a resposta anterior no topo.
// Escolha única avança no toque; o resto tem ação fixa no pé. O teste de 1 minuto (4 perguntas com número +
// meta em 1 toque + tela curta "Seu ponto de partida") entra logo após objetivo e experiência.
export function Conversation({
  uid,
  mode = 'flow',
  initialAnswers,
  initialStep,
  initialQuizDraft,
  existingQuiz = null,
  catalog = null,
  catalogStatus = null,
  intro = [],
  ctx,
  onFinish,
  onSaveQuiz,
  onLater,
  onCancel,
}) {
  const formId = useId()
  const editing = mode === 'edit'
  const [answers, setAnswers] = useState(initialAnswers)
  const [quizState, setQuizState] = useState(() => initialQuizDraft ?? emptyQuizDraft())
  const [step, setStep] = useState(initialStep)
  const [firstStep] = useState(initialStep)
  const [direction, setDirection] = useState('forward')
  const [pending, setPending] = useState(() => prefill(initialStep, initialAnswers, ctx))
  const [rawQuizInput, setRawQuizInput] = useState(() => initialRawFor(initialStep, initialQuizDraft))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const timer = useRef(null)
  const title = useRef(null)

  const hasExistingQuiz = Boolean(existingQuiz)
  const flowSteps = useMemo(
    () => (editing ? STEPS : buildFlowSteps({ hasExistingQuiz, quizSkipped: quizState.skipped })),
    [editing, hasExistingQuiz, quizState.skipped],
  )

  // Se o quiz já existente da conta (teste público) terminar de carregar logo ao entrar no bloco do teste,
  // pula as perguntas direto para o resultado sem precisar de efeito nem render extra.
  const activeStep =
    !editing && hasExistingQuiz && (isQuizQuestionStep(step) || step === QUIZ_GOAL_STEP) && Object.keys(quizState.answers).length === 0
      ? QUIZ_RESULT_STEP
      : step

  const values = { ...answers, ...pending }
  const question = QUESTIONS[activeStep]
  const quizQuestion = questionForQuizStep(activeStep)
  const Icon = STEP_ICONS[activeStep]
  const isResultStep = activeStep === QUIZ_RESULT_STEP
  const isGoalStep = activeStep === QUIZ_GOAL_STEP
  const isQuizInputStep = isQuizQuestionStep(activeStep) || isGoalStep
  const suggestedGoal = useMemo(() => suggestQuizGoal(quizState.answers), [quizState.answers])
  const selectedGoal = quizState.goal ?? suggestedGoal

  const placement = useMemo(() => {
    if (!isResultStep || !catalog) return null
    if (hasExistingQuiz) return resolveSavedPlacement(catalog, existingQuiz)
    return computeIntakePlacement(catalog, quizState.answers, { goalKey: selectedGoal })
  }, [isResultStep, catalog, hasExistingQuiz, existingQuiz, quizState.answers, selectedGoal])

  useEffect(() => () => clearTimeout(timer.current), [])

  // Pergunta nova: leitor de tela começa por ela (sem rolar a tela de novo).
  useEffect(() => {
    title.current?.focus({ preventScroll: true })
  }, [activeStep])

  function go(next, towards, baseAnswers, baseQuiz = quizState) {
    clearTimeout(timer.current)
    setPicking(false)
    setDirection(towards)
    setStep(next)
    setPending(prefill(next, baseAnswers, ctx))
    setRawQuizInput(initialRawFor(next, baseQuiz))
    setError(null)
    window.scrollTo({ top: 0 })
  }

  async function finish(final) {
    const problem = intakeProblem(final)
    if (problem && !editing) {
      go(problem.step, 'back', final)
      setError(problem.message)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onFinish(final)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  function advanceIntake(next) {
    setAnswers(next)
    if (editing) {
      finish(next)
      return
    }
    saveDraft(globalThis.localStorage, uid, next)
    const following = nextFlowStep(activeStep, flowSteps)
    if (following) go(following, 'forward', next)
    else finish(next)
  }

  function skipQuiz() {
    if (busy || picking) return
    const nextQuiz = { ...quizState, skipped: true }
    setQuizState(nextQuiz)
    saveQuizDraft(globalThis.localStorage, uid, nextQuiz)
    const nextSteps = buildFlowSteps({ hasExistingQuiz, quizSkipped: true })
    const resumeStep = nextFlowStep('experiencia', nextSteps) ?? 'dias'
    go(resumeStep, 'forward', answers, nextQuiz)
  }

  function pickQuizGoal(goalKey) {
    if (busy || picking) return
    const nextQuiz = { ...quizState, goal: goalKey, skipped: false }
    setQuizState(nextQuiz)
    setError(null)
    setPicking(true)
    saveQuizDraft(globalThis.localStorage, uid, nextQuiz)
    timer.current = setTimeout(() => {
      go(QUIZ_RESULT_STEP, 'forward', answers, nextQuiz)
    }, AUTO_DELAY_MS)
  }

  async function confirmQuizResult() {
    if (busy || picking) return
    setBusy(true)
    setError(null)
    try {
      if (!hasExistingQuiz && onSaveQuiz && placement?.ok) {
        const record = buildQuizRecord(placement)
        if (record) await onSaveQuiz(record)
      }
      const nextQuiz = { ...quizState, confirmed: true }
      setQuizState(nextQuiz)
      saveQuizDraft(globalThis.localStorage, uid, nextQuiz)
      const following = nextFlowStep(QUIZ_RESULT_STEP, flowSteps)
      setBusy(false)
      if (following) go(following, 'forward', answers, nextQuiz)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  function submit(event) {
    event?.preventDefault()
    if (busy || picking) return

    if (quizQuestion) {
      const parsed = parseAnswer(quizQuestion.key, rawQuizInput)
      if (!parsed.ok) {
        setError(parsed.error)
        return
      }
      const nextQuiz = {
        ...quizState,
        answers: { ...quizState.answers, [quizQuestion.key]: parsed.value },
        skipped: false,
      }
      setQuizState(nextQuiz)
      saveQuizDraft(globalThis.localStorage, uid, nextQuiz)
      const following = nextFlowStep(activeStep, flowSteps)
      if (following) go(following, 'forward', answers, nextQuiz)
      return
    }

    if (isGoalStep) {
      const nextQuiz = { ...quizState, goal: selectedGoal, skipped: false }
      setQuizState(nextQuiz)
      saveQuizDraft(globalThis.localStorage, uid, nextQuiz)
      go(QUIZ_RESULT_STEP, 'forward', answers, nextQuiz)
      return
    }

    const merged = { ...answers, ...pending }
    const problem = stepProblem(activeStep, merged)
    if (problem) {
      setError(problem)
      return
    }
    advanceIntake({ ...answers, ...stepAnswer(activeStep, merged) })
  }

  function set(patch) {
    setPending((prev) => ({ ...prev, ...patch }))
    setError(null)
  }

  function pick(patch) {
    set(patch)
    if (editing || busy || picking) return
    setPicking(true)
    const next = { ...answers, ...stepAnswer(activeStep, { ...answers, ...pending, ...patch }) }
    timer.current = setTimeout(() => advanceIntake(next), AUTO_DELAY_MS)
  }

  const previous = previousFlowStep(activeStep, flowSteps)
  const echo =
    !editing && direction === 'forward' && activeStep !== firstStep && previous
      ? isQuizStep(previous)
        ? quizAnswerText(previous, quizState)
        : answerText(previous, answers)
      : null
  const bubbles = !editing && activeStep === firstStep ? intro : []
  const auto = AUTO_STEPS.has(activeStep) && !editing
  const optional = OPTIONAL_STEPS.has(activeStep)
  const chosenFood = (values.food?.length ?? 0) > 0 || Boolean(values.foodNote)
  const last = !editing && !nextFlowStep(activeStep, flowSteps)
  const hint = question?.hint?.({ ...ctx, editing }) ?? null
  const meta = progressMeta(activeStep, flowSteps)

  let cta = null
  if (isResultStep) {
    const canContinue = Boolean(placement?.ok)
    cta = (
      <div className="mx-auto flex w-full max-w-[520px] flex-col gap-1.5">
        {canContinue ? (
          <Button type="button" size="lg" className="h-14 w-full rounded-2xl text-base" disabled={busy} onClick={confirmQuizResult}>
            {busy && <Spinner className="size-[18px] text-primary-foreground" />}
            Continuar cadastro
            {!busy && <ArrowRight />}
          </Button>
        ) : (
          <Button type="button" size="lg" variant="secondary" className="h-14 w-full rounded-2xl text-base" onClick={skipQuiz}>
            Seguir cadastro sem o teste
          </Button>
        )}
      </div>
    )
  } else if (isQuizInputStep) {
    cta = (
      <div className="mx-auto flex w-full max-w-[520px] flex-col gap-1.5">
        <Button type="submit" form={formId} size="lg" className="h-14 w-full rounded-2xl text-base" disabled={busy || picking}>
          {isGoalStep ? 'Ver meu ponto de partida' : 'Continuar'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-11 w-full rounded-xl text-sm text-muted-foreground hover:text-foreground"
          disabled={busy || picking}
          onClick={skipQuiz}
        >
          Não sei / pular o teste
        </Button>
      </div>
    )
  } else if (!auto) {
    const skip = optional && !chosenFood
    cta = (
      <Button
        type={skip ? 'button' : 'submit'}
        form={skip ? undefined : formId}
        size="lg"
        variant={skip ? 'secondary' : 'default'}
        className="mx-auto flex h-14 w-full max-w-[520px] rounded-2xl text-base"
        disabled={busy}
        onClick={skip ? () => advanceIntake(skipStep(activeStep, answers)) : undefined}
      >
        {busy && <Spinner className={cn('size-[18px]', !skip && 'text-primary-foreground')} />}
        {editing ? 'Salvar' : skip ? (last ? 'Pular e concluir' : 'Pular') : last ? 'Concluir ficha' : 'Continuar'}
      </Button>
    )
  }

  return (
    <div className="min-h-dvh">
      <TopBar
        meta={meta}
        wide={isResultStep}
        editing={editing}
        onCancel={onCancel}
        onLater={onLater}
        onBack={previous ? () => go(previous, 'back', answers) : null}
      />
      <main
        className={cn(
          'mx-auto w-full px-5 pt-5',
          isResultStep ? 'max-w-[780px] pb-[calc(env(safe-area-inset-bottom,0px)+8rem)]' : 'max-w-[560px]',
          isQuizInputStep ? 'pb-[calc(env(safe-area-inset-bottom,0px)+11.5rem)]' : !isResultStep && 'pb-[calc(env(safe-area-inset-bottom,0px)+9rem)]',
        )}
      >
        <div key={activeStep} className="jf-step" data-direction={direction}>
          {isResultStep ? (
            <>
              <h1 ref={title} tabIndex={-1} className="jf-display text-[2.625rem] leading-[0.98] focus-visible:outline-none">
                {question.title}
              </h1>
              {catalogStatus?.isPending && !catalog ? (
                <div className="mt-6">
                  <LoadingLine>Calculando seus degraus</LoadingLine>
                </div>
              ) : catalogStatus?.isError && !catalog ? (
                <div className="mt-6">
                  <ErrorBlock message="Não deu para carregar a árvore de skills agora." onRetry={() => catalogStatus.refetch?.()} />
                </div>
              ) : placement?.ok ? (
                <div className="mt-5 space-y-3">
                  <p className="text-[15px] text-muted-foreground">
                    {hasExistingQuiz
                      ? 'Você já fez o teste de 1 minuto antes. Mantivemos o seu resultado aqui.'
                      : 'Nada aqui conta como conquista ainda. É só onde começar no mapa.'}
                  </p>
                  <ul className="grid gap-3 md:grid-cols-2">
                    {placement.tracks.map((item) => (
                      <li key={item.trackId} className="jf-surface rounded-3xl p-4">
                        <p className="text-[13px] font-medium text-primary">{item.trackName}</p>
                        <p className="mt-1 text-[17px] font-semibold">{item.skill?.name}</p>
                        <p className="mt-1 text-[13px] text-muted-foreground">{item.skill?.criterion}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="mt-4 min-h-6">
                <ErrorLine>{error}</ErrorLine>
              </div>
            </>
          ) : (
            <>
              <div className="mb-5 flex min-h-10 items-center justify-between gap-5">
                {Icon && <Icon className="size-8 shrink-0 text-primary" strokeWidth={1.65} aria-hidden="true" />}
                {echo && (
                  <p className="flex min-w-0 items-center gap-1.5 text-right text-sm text-muted-foreground">
                    <Check aria-hidden="true" className="size-4 shrink-0 text-primary" />
                    <span>
                      <span className="sr-only">Resposta anterior: </span>
                      {echo}
                    </span>
                  </p>
                )}
              </div>
              {bubbles.length > 0 && (
                <p className="mb-3 text-[15px] leading-snug text-secondary-foreground">{bubbles.join(' ')}</p>
              )}
              <h1 ref={title} tabIndex={-1} className="jf-display max-w-[20ch] text-[2.625rem] leading-[1.02] focus-visible:outline-none">
                {question.title}
              </h1>
              {hint && (
                <p id={`${formId}-dica`} className="mt-3 text-[15px] leading-snug text-muted-foreground">
                  {hint}
                </p>
              )}

              <form id={formId} onSubmit={submit} onInput={() => setError(null)} noValidate className="mt-7">
                {quizQuestion ? (
                  <QuizNumberStep
                    question={quizQuestion}
                    rawValue={rawQuizInput}
                    onChangeRaw={(val) => {
                      setRawQuizInput(val)
                      setError(null)
                    }}
                    inputId={`${formId}-${quizQuestion.key}`}
                    hintId={hint ? `${formId}-dica` : undefined}
                    errorId={error ? `${formId}-erro` : undefined}
                    hasError={Boolean(error)}
                    isLastQuestion={activeStep === QUIZ_QUESTION_STEPS.at(-1)}
                  />
                ) : isGoalStep ? (
                  <QuizGoalStep selectedGoal={selectedGoal} suggestedGoal={suggestedGoal} onPick={pickQuizGoal} />
                ) : (
                  <StepBody step={activeStep} values={values} set={set} pick={pick} ctx={{ ...ctx, id: formId }} />
                )}
                <div id={`${formId}-erro`} className="mt-4 min-h-6">
                  <ErrorLine>{error}</ErrorLine>
                </div>
              </form>
              {auto && values[STEP_KEYS[activeStep][0]] != null && !picking && (
                <p className="text-center text-[14px] text-muted-foreground">Toque na resposta para seguir.</p>
              )}
            </>
          )}
        </div>
      </main>
      {cta && <CtaBar>{cta}</CtaBar>}
    </div>
  )
}

// O que a tela já mostra preenchido: o peso parte do último registro (só vira resposta no "Continuar").
function prefill(step, answers, ctx) {
  if (step === 'peso' && answers.weightKg == null && ctx.last?.weightKg != null) return { weightKg: ctx.last.weightKg }
  return {}
}
