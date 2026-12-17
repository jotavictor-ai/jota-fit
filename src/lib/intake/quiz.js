// Teste de 1 minuto dentro do cadastro (sem Firebase, sem React).
// Todo cálculo de degrau e validação passa exclusivamente por src/lib/explorer/placement.js.
import {
  QUESTION_BY_KEY,
  QUIZ_QUESTIONS,
  buildPlacementIndex,
  calculatePlacement,
  findBandIndex,
  parseAnswer,
} from '../explorer/placement.js'
import { EXPLORER_GOALS, sanitizeQuiz } from '../explorer/storage.js'
import { STORAGE_PREFIX } from '../session.js'
import { STEPS, stepProblem } from './model.js'

export const INTAKE_QUIZ_GOALS = [
  { key: 'barra', label: 'Barra fixa', skill: 'barra', hint: 'Primeira puxada limpa até passar o queixo' },
  { key: 'parada-de-mao', label: 'Parada de mão', skill: 'parada-livre', hint: 'Equilíbrio livre de cabeça para baixo' },
  { key: 'muscle-up', label: 'Muscle up', skill: 'muscle-up', hint: 'Subir por cima da barra num movimento só' },
  { key: 'pistol', label: 'Pistol', skill: 'pistol', hint: 'Agachamento completo numa perna só' },
]

export const QUIZ_QUESTION_STEPS = QUIZ_QUESTIONS.map((item) => `teste_${item.key}`)
export const QUIZ_GOAL_STEP = 'teste_meta'
export const QUIZ_RESULT_STEP = 'teste_resultado'
export const QUIZ_STEPS = [...QUIZ_QUESTION_STEPS, QUIZ_GOAL_STEP, QUIZ_RESULT_STEP]

const QUESTION_BY_STEP = Object.fromEntries(QUIZ_QUESTIONS.map((item) => [`teste_${item.key}`, item]))
const QUIZ_STEP_SET = new Set(QUIZ_STEPS)

// O teste entra logo após objetivo e experiência: o ritmo já começou e o resultado aparece antes dos dados de corpo e dieta.
export const QUIZ_INSERT_AFTER = 'experiencia'

export function isQuizStep(step) {
  return QUIZ_STEP_SET.has(step)
}

export function isQuizQuestionStep(step) {
  return Boolean(QUESTION_BY_STEP[step])
}

export function questionForQuizStep(step) {
  return QUESTION_BY_STEP[step] ?? null
}

export function buildFlowSteps({ hasExistingQuiz = false, quizSkipped = false } = {}) {
  const split = STEPS.indexOf(QUIZ_INSERT_AFTER) + 1
  const before = STEPS.slice(0, split)
  const after = STEPS.slice(split)
  if (hasExistingQuiz) return [...before, QUIZ_RESULT_STEP, ...after]
  if (quizSkipped) return [...before, ...after]
  return [...before, ...QUIZ_STEPS, ...after]
}

export function nextFlowStep(step, flowSteps) {
  const index = flowSteps.indexOf(step)
  return index >= 0 && index < flowSteps.length - 1 ? flowSteps[index + 1] : null
}

export function previousFlowStep(step, flowSteps) {
  const index = flowSteps.indexOf(step)
  return index > 0 ? flowSteps[index - 1] : null
}

function isIntakeStepAnswered(step, answers) {
  if (step === 'alimentacao') return Array.isArray(answers?.food) && stepProblem(step, answers) == null
  if (step === 'limitacoes') return Array.isArray(answers?.limitations) && stepProblem(step, answers) == null
  if (step === 'peso') return answers?.targetWeightKg !== undefined && stepProblem(step, answers) == null
  return stepProblem(step, answers) == null
}

function isQuizStepAnswered(step, quizState) {
  const question = questionForQuizStep(step)
  if (question) {
    const val = quizState?.answers?.[question.key]
    return val !== undefined && parseAnswer(question.key, val).ok
  }
  if (step === QUIZ_GOAL_STEP) return EXPLORER_GOALS.includes(quizState?.goal)
  if (step === QUIZ_RESULT_STEP) return Boolean(quizState?.confirmed)
  return false
}

export function firstOpenFlowStep(intakeAnswers = {}, quizState = {}, { hasExistingQuiz = false, quizSkipped = false } = {}) {
  const flowSteps = buildFlowSteps({ hasExistingQuiz, quizSkipped: quizSkipped || Boolean(quizState?.skipped) })
  return flowSteps.find((step) => (isQuizStep(step) ? !isQuizStepAnswered(step, quizState) : !isIntakeStepAnswered(step, intakeAnswers))) ?? null
}

export function suggestQuizGoal(answers = {}) {
  const parsed = parseAnswer('barras', answers?.barras)
  if (parsed.ok) {
    if (parsed.value === 0) return 'barra'
    if (parsed.value >= 10) return 'muscle-up'
  }
  return 'parada-de-mao'
}

export function goalInfo(goalKey) {
  return INTAKE_QUIZ_GOALS.find((item) => item.key === goalKey) ?? INTAKE_QUIZ_GOALS[1]
}

export function formatQuizAnswer(questionKey, value) {
  const question = QUESTION_BY_KEY[questionKey]
  if (!question || value == null) return ''
  if (question.unit === 's') return `${value} s`
  if (questionKey === 'flexoes') return value === 1 ? '1 flexão' : `${value} flexões`
  if (questionKey === 'barras') return value === 1 ? '1 barra' : `${value} barras`
  return value === 1 ? '1 agachamento' : `${value} agachamentos`
}

export function formatShortcutLabel(question, value) {
  return question.unit === 's' ? `${value} s` : String(value)
}

export function quizAnswerText(step, quizState = {}) {
  const question = questionForQuizStep(step)
  if (question) {
    const value = quizState?.answers?.[question.key]
    return value == null ? '' : formatQuizAnswer(question.key, value)
  }
  if (step === QUIZ_GOAL_STEP && quizState?.goal) return goalInfo(quizState.goal).label
  return ''
}

export function computeIntakePlacement(catalog, rawAnswers, { goalKey } = {}) {
  if (!catalog) return { ok: false, errors: { catalog: 'Catálogo indisponível.' } }
  const resolvedGoal = EXPLORER_GOALS.includes(goalKey) ? goalKey : suggestQuizGoal(rawAnswers)
  return calculatePlacement(catalog, rawAnswers, {
    goals: INTAKE_QUIZ_GOALS,
    goalKey: resolvedGoal,
  })
}

export function buildQuizRecord(placement, { at = new Date().toISOString() } = {}) {
  if (!placement?.ok || !placement.goal?.key) return null
  return sanitizeQuiz({
    goal: placement.goal.key,
    start: placement.start,
    answers: placement.answers,
    at,
  })
}

// Resolve um quiz já gravado (ex.: veio do teste público) via placement.js, preservando eventuais degraus
// ajustados para baixo na página pública.
export function resolveSavedPlacement(catalog, rawQuiz) {
  const saved = sanitizeQuiz(rawQuiz)
  if (!catalog || !saved) return { ok: false }
  const index = buildPlacementIndex(catalog)
  const stepsDown = {}
  for (const { question, track } of index.placementTracks) {
    const bands = track.placement.bands
    const baseIndex = findBandIndex(bands, saved.answers[question.key])
    const matchedIndex = bands.findIndex((band) => band.start === saved.start[track.id])
    if (matchedIndex >= 0 && matchedIndex < baseIndex) {
      stepsDown[track.id] = baseIndex - matchedIndex
    }
  }
  const result = calculatePlacement(index, saved.answers, {
    goals: INTAKE_QUIZ_GOALS,
    goalKey: saved.goal,
    stepsDown,
  })
  if (!result.ok) return result

  // Garante fidelidade ao start gravado mesmo se alguma faixa mudar no catálogo.
  const tracks = result.tracks.map((item) => {
    const savedId = saved.start[item.trackId]
    if (!savedId || savedId === item.startSkillId) return item
    const savedSkill = index.skillsById.get(savedId)
    return savedSkill ? { ...item, startSkillId: savedId, skill: savedSkill } : item
  })
  return { ...result, start: { ...saved.start }, tracks }
}

export function progressMeta(step, flowSteps) {
  const index = Math.max(0, flowSteps.indexOf(step))
  const total = Math.max(1, flowSteps.length)
  if (isQuizQuestionStep(step)) {
    const num = QUIZ_QUESTION_STEPS.indexOf(step) + 1
    return { index, total, label: `${num}/${QUIZ_QUESTION_STEPS.length}`, valuetext: `Teste de força: pergunta ${num} de ${QUIZ_QUESTION_STEPS.length}` }
  }
  if (step === QUIZ_GOAL_STEP) {
    return { index, total, label: 'Meta', valuetext: 'Escolha sua meta inicial' }
  }
  if (step === QUIZ_RESULT_STEP) {
    return { index, total, label: '', valuetext: 'Seu ponto de partida' }
  }
  const intakeIndex = STEPS.indexOf(step)
  const num = intakeIndex >= 0 ? intakeIndex + 1 : index + 1
  return { index, total, label: `${num}/${STEPS.length}`, valuetext: `Pergunta ${num} de ${STEPS.length}` }
}

// ---------- rascunho local do teste no cadastro ----------

const quizDraftKey = (uid) => `${STORAGE_PREFIX}ficha-teste:${uid}`

export function emptyQuizDraft() {
  return { answers: {}, goal: null, skipped: false, confirmed: false }
}

export function readQuizDraft(storage, uid) {
  try {
    const raw = storage?.getItem?.(quizDraftKey(uid))
    if (!raw) return emptyQuizDraft()
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return emptyQuizDraft()
    const answers = {}
    if (parsed.answers && typeof parsed.answers === 'object') {
      for (const question of QUIZ_QUESTIONS) {
        const checked = parseAnswer(question.key, parsed.answers[question.key])
        if (checked.ok) answers[question.key] = checked.value
      }
    }
    const goal = EXPLORER_GOALS.includes(parsed.goal) ? parsed.goal : null
    return {
      answers,
      goal,
      skipped: parsed.skipped === true,
      confirmed: parsed.confirmed === true,
    }
  } catch {
    return emptyQuizDraft()
  }
}

export function saveQuizDraft(storage, uid, draft) {
  const clean = {
    answers: draft?.answers ?? {},
    goal: EXPLORER_GOALS.includes(draft?.goal) ? draft.goal : null,
    skipped: draft?.skipped === true,
    confirmed: draft?.confirmed === true,
  }
  try {
    storage?.setItem?.(quizDraftKey(uid), JSON.stringify(clean))
  } catch {
    // armazenamento bloqueado: o fluxo segue normal
  }
}

export function clearQuizDraft(storage, uid) {
  try {
    storage?.removeItem?.(quizDraftKey(uid))
  } catch {
    // nada a fazer
  }
}
