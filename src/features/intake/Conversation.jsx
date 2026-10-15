import { useEffect, useId, useRef, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { Monogram } from '@/components/BrandMark'
import { CtaBar } from '@/components/CtaBar'
import { ErrorLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import { AUTO_STEPS, OPTIONAL_STEPS, STEPS, STEP_KEYS, answerText, intakeProblem, nextStep, previousStep, saveDraft, skipStep, stepAnswer, stepProblem } from '@/lib/intake/model'
import { cn } from '@/lib/utils'
import { QUESTIONS } from './copy'
import { StepBody } from './questions'

// Escolha única: o chip fica ouro por um instante antes da próxima pergunta (dá para ver o que foi tocado).
const AUTO_DELAY_MS = 180

function TopBar({ index, onBack, onLater, editing, onCancel }) {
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
  const total = STEPS.length
  return (
    <header className="jf-safe-top sticky top-0 z-30 bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-[560px] items-center gap-2 px-2">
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
            aria-valuemax={total}
            aria-valuenow={index + 1}
            aria-valuetext={`Pergunta ${index + 1} de ${total}`}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"
          >
            <div className="jf-progress-fill h-full w-full rounded-full bg-primary" style={{ transform: `scaleX(${(index + 1) / total})` }} />
          </div>
          <span aria-hidden="true" className="jf-num w-8 shrink-0 text-right text-[15px] text-muted-foreground">
            {index + 1}/{total}
          </span>
        </div>
        <Button variant="ghost" size="sm" className="shrink-0 px-3 text-secondary-foreground" onClick={onLater}>
          Fazer depois
        </Button>
      </div>
    </header>
  )
}

// Ficha em conversa: uma pergunta por tela, em bolha, com a resposta anterior repetida do lado da pessoa.
// Escolha única avança no toque; o resto tem "Continuar" fixo no pé. As respostas vão para um rascunho no
// aparelho a cada passo (sair e voltar retoma daqui). O voltar do celular sai da conversa (o rascunho fica);
// a seta do topo volta uma pergunta. mode 'edit': uma pergunta só, com "Salvar".
export function Conversation({ uid, mode = 'flow', initialAnswers, initialStep, intro = [], ctx, onFinish, onLater, onCancel }) {
  const formId = useId()
  const editing = mode === 'edit'
  const [answers, setAnswers] = useState(initialAnswers)
  const [step, setStep] = useState(initialStep)
  const [firstStep] = useState(initialStep)
  const [direction, setDirection] = useState('forward')
  const [pending, setPending] = useState(() => prefill(initialStep, initialAnswers, ctx))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const timer = useRef(null)
  const title = useRef(null)
  const values = { ...answers, ...pending }
  const index = STEPS.indexOf(step)
  const question = QUESTIONS[step]

  useEffect(() => () => clearTimeout(timer.current), [])

  // Pergunta nova: leitor de tela começa por ela (sem rolar a tela de novo).
  useEffect(() => {
    title.current?.focus({ preventScroll: true })
  }, [step])

  function go(next, towards, base) {
    clearTimeout(timer.current)
    setPicking(false)
    setDirection(towards)
    setStep(next)
    setPending(prefill(next, base, ctx))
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

  function advance(next) {
    setAnswers(next)
    if (editing) {
      finish(next)
      return
    }
    saveDraft(globalThis.localStorage, uid, next)
    const following = nextStep(step)
    if (following) go(following, 'forward', next)
    else finish(next)
  }

  function submit(event) {
    event?.preventDefault()
    if (busy || picking) return
    const merged = { ...answers, ...pending }
    const problem = stepProblem(step, merged)
    if (problem) {
      setError(problem)
      return
    }
    advance({ ...answers, ...stepAnswer(step, merged) })
  }

  function set(patch) {
    setPending((prev) => ({ ...prev, ...patch }))
    setError(null)
  }

  function pick(patch) {
    set(patch)
    if (editing || busy || picking) return
    setPicking(true)
    const next = { ...answers, ...stepAnswer(step, { ...answers, ...pending, ...patch }) }
    timer.current = setTimeout(() => advance(next), AUTO_DELAY_MS)
  }

  const previous = previousStep(step)
  const echo = !editing && direction === 'forward' && step !== firstStep && previous ? answerText(previous, answers) : null
  const bubbles = !editing && step === firstStep ? intro : []
  const auto = AUTO_STEPS.has(step) && !editing
  const optional = OPTIONAL_STEPS.has(step)
  const chosenFood = (values.food?.length ?? 0) > 0 || Boolean(values.foodNote)
  const last = !editing && !nextStep(step)
  const hint = question.hint({ ...ctx, editing })

  let cta = null
  if (!auto) {
    const skip = optional && !chosenFood
    cta = (
      <Button
        type={skip ? 'button' : 'submit'}
        form={skip ? undefined : formId}
        size="lg"
        variant={skip ? 'secondary' : 'default'}
        className="h-14 w-full rounded-2xl text-base"
        disabled={busy}
        onClick={skip ? () => advance(skipStep(step, answers)) : undefined}
      >
        {busy && <Spinner className={cn('size-[18px]', !skip && 'text-primary-foreground')} />}
        {editing ? 'Salvar' : skip ? (last ? 'Pular e concluir' : 'Pular') : last ? 'Concluir ficha' : 'Continuar'}
      </Button>
    )
  }

  return (
    <div className="min-h-dvh">
      <TopBar index={index} editing={editing} onCancel={onCancel} onLater={onLater} onBack={previous ? () => go(previous, 'back', answers) : null} />
      <main className="mx-auto w-full max-w-[560px] px-5 pb-[calc(env(safe-area-inset-bottom,0px)+9rem)] pt-5">
        <div key={step} className="jf-step" data-direction={direction}>
          {echo && (
            <p className="mb-5 ml-auto w-fit max-w-[85%] rounded-[1.25rem] rounded-br-md bg-primary/[0.14] px-4 py-2.5 text-[15px] font-semibold leading-snug text-primary">
              <span className="sr-only">Sua resposta: </span>
              {echo}
            </p>
          )}
          <div className="flex items-end gap-2.5">
            <span aria-hidden="true" className="jf-surface-2 mb-0.5 grid size-9 shrink-0 place-items-center rounded-full text-primary">
              <Monogram className="h-[15px]" />
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              {bubbles.map((text) => (
                <p key={text} className="w-fit max-w-full rounded-[1.375rem] bg-card-raised px-4 py-3 text-[16px] leading-snug text-secondary-foreground shadow-[var(--hairline)]">
                  {text}
                </p>
              ))}
              <h1
                ref={title}
                tabIndex={-1}
                className="w-fit max-w-full rounded-[1.375rem] rounded-bl-md bg-card-raised px-4 py-3 text-[1.375rem] font-semibold leading-snug shadow-[var(--hairline)] [text-wrap:pretty] focus-visible:outline-none"
              >
                {question.title}
              </h1>
            </div>
          </div>
          {hint && <p className="mt-2.5 pl-[2.875rem] text-[14px] leading-snug text-muted-foreground">{hint}</p>}

          <form id={formId} onSubmit={submit} onInput={() => setError(null)} noValidate className="mt-7">
            <StepBody step={step} values={values} set={set} pick={pick} ctx={{ ...ctx, id: formId }} />
            <div className="mt-4 min-h-6">
              <ErrorLine>{error}</ErrorLine>
            </div>
          </form>
          {auto && values[STEP_KEYS[step][0]] != null && !picking && (
            <p className="text-center text-[14px] text-muted-foreground">Toque na resposta para seguir.</p>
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
