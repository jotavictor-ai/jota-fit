// Leitura pura de uma skill com o progresso do usuário (sem React, sem Firebase).
// Reaproveita apenas os dados que já existem (target, criterion, progresso, bandas de elástico e techCheck)
// e as regras de model.js, sem inventar faixas ou critérios novos.
import { toMillis } from '../invite-model.js'
import { assistLabel } from '../training/assist.js'
import { formatDayMonth, localDateKey } from '../training/dates.js'
import {
  attemptScore,
  bestAttempt,
  criterionDetail,
  criterionMet,
  entryScore,
  formatAttempt,
  formatTarget,
  isDone,
  matchesAssist,
  missingPrereqs,
  skillState,
} from './model.js'

const clamp01 = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0)

function firstWord(name) {
  return String(name ?? '').trim().split(/\s+/)[0] || ''
}

// Linha única do que fazer hoje a partir de skill.target (séries, reps/tempo, lado e faixa de elástico).
export function formatTodayLine(skill) {
  if (!skill?.target) return ''
  const base = formatTarget(skill)
  const assist = skill.target.assist
  if (!assist) return base
  if (assist === 'any') return `${base} · com elástico`
  if (assist === 'optional') return `${base} · com ou sem elástico`
  const band = assistLabel([assist])
  return band ? `${base} · elástico ${band}` : base
}

function unitPhrase(skill, gap) {
  if (skill.kind === 'hold') return gap === 1 ? '1 segundo' : `${gap} segundos`
  return gap === 1 ? '1 repetição' : `${gap} repetições`
}

function bandRequirementText(skill) {
  const required = skill?.target?.assist
  if (!required) return 'Falta fazer sem elástico'
  if (required === 'any') return 'Falta fazer com elástico'
  if (required === 'optional') return 'Nenhuma tentativa elegível ainda'
  const band = assistLabel([required])
  return band ? `Falta fazer com elástico ${band}` : 'Falta fazer com o elástico pedido'
}

function blockedRemainingText(skill, missing) {
  if (missing.length === 1) return `Precisa de ${missing[0].name}`
  if (missing.length === 2) return `Precisa de ${missing[0].name} e ${missing[1].name}`
  if (missing.length > 2) return `Precisa de ${missing[0].name}, ${missing[1].name} e mais ${missing.length - 2}`
  return skill.prereqs?.length === 1
    ? 'Conquiste o degrau anterior ou teste agora'
    : 'Conquiste os degraus anteriores ou teste agora'
}

function inProgressRemainingText(skill, entry, best, { own, met, pendingTechnique }) {
  if (met) return own ? 'Critério batido. Marque como conquistada.' : 'Critério batido numa tentativa.'

  if (pendingTechnique) {
    const total = skill.techCheck.length
    const checked = skill.techCheck.filter((_, index) => best?.checked?.includes(index)).length
    const pending = Math.max(1, total - checked)
    return pending === 1
      ? 'Falta 1 item de técnica para confirmar'
      : `Faltam ${pending} itens de técnica para confirmar`
  }

  if (!best) {
    return (entry?.attempts?.length ?? 0) > 0 ? bandRequirementText(skill) : 'Nenhuma tentativa ainda'
  }

  const target = skill.target
  const valueGap = Math.max(0, target.value - best.value)
  const setsGap = Math.max(0, target.sets - (best.sets ?? 1))
  const side = target.perSide ? ' de cada lado' : ''
  const hasTech = Boolean(skill.techCheck?.length)

  if (valueGap > 0 && setsGap === 0) {
    const perSet = target.sets > 1 ? ' por série' : ''
    const core = `${unitPhrase(skill, valueGap)}${perSet}${side}`
    const verb = valueGap === 1 ? 'Falta' : 'Faltam'
    return hasTech ? `${verb} ${core} e confirmar a técnica` : `${verb} ${core}`
  }

  if (valueGap === 0 && setsGap > 0) {
    const setsPhrase = setsGap === 1 ? '1 série' : `${setsGap} séries`
    const verb = setsGap === 1 ? 'Falta' : 'Faltam'
    return hasTech ? `${verb} ${setsPhrase} e confirmar a técnica` : `${verb} ${setsPhrase}`
  }

  if (valueGap > 0 && setsGap > 0) {
    const valPhrase = `${unitPhrase(skill, valueGap)}${side}`
    const setsPhrase = setsGap === 1 ? '1 série' : `${setsGap} séries`
    return hasTech
      ? `Faltam ${valPhrase}, ${setsPhrase} e confirmar a técnica`
      : `Faltam ${valPhrase} e ${setsPhrase}`
  }

  return own ? 'Critério batido. Marque como conquistada.' : 'Critério batido numa tentativa.'
}

function buildValidationText(skill, entry, state, { own }) {
  if (state === 'aguardando') {
    return own && skill.xp ? `Os ${skill.xp} XP entram com a validação.` : null
  }
  const validated = entry?.validatedBy
  if (!validated) return null
  const who = firstWord(validated.name)
  const atMs = toMillis(validated.at)
  const when = atMs ? ` em ${formatDayMonth(localDateKey(atMs))}` : ''
  const xpPart = skill.xp ? ` · ${skill.xp} XP confirmados` : ''
  return who ? `Validada por ${who}${when}${xpPart}` : `Validada${when}${xpPart}`
}

/**
 * Devolve o resumo de leitura de uma skill para o progresso do usuário:
 * - todayLine: linha curta de séries/alvo de hoje (ex.: "3 × 8", "3 × 3 · elástico médio", "30 s")
 * - criterionText: texto completo do critério
 * - criterionDetail: complemento do critério sem repetir a meta inicial
 * - fraction: progresso de 0 a 1
 * - percent: inteiro 0 a 100
 * - remainingText: quanto falta em palavras simples
 */
export function readSkillSummary(skill, progress, options = {}) {
  const { state: explicitState, catalog = null, coachSince = null, coachName = null, own = true } = options
  if (!skill) {
    return {
      state: null,
      hasProgress: false,
      todayLine: '',
      criterionText: '',
      criterionDetail: '',
      fraction: 0,
      percent: 0,
      remainingText: '',
      bestText: null,
      bestDate: null,
      achievedDate: null,
      validationText: null,
      met: false,
      pendingTechnique: false,
      missingPrereqs: [],
    }
  }

  const todayLine = formatTodayLine(skill)
  const criterionText = String(skill.criterion ?? '').trim() || formatTarget(skill)
  const detail = criterionDetail(skill)
  const hasProgress = Boolean(progress)

  if (!hasProgress && !explicitState) {
    return {
      state: null,
      hasProgress: false,
      todayLine,
      criterionText,
      criterionDetail: detail,
      fraction: 0,
      percent: 0,
      remainingText: 'Seu progresso aparece quando a internet voltar.',
      bestText: null,
      bestDate: null,
      achievedDate: null,
      validationText: null,
      met: false,
      pendingTechnique: false,
      missingPrereqs: [],
    }
  }

  const entry = progress?.skills?.[skill.id] ?? null
  const state = explicitState ?? skillState(skill, progress, { coachSince })
  const done = isDone(state)
  const eligibleBest = entry?.best && matchesAssist(skill, entry.best.assist)
    ? entry.best
    : bestAttempt(skill, entry?.attempts)
  const met = !done && criterionMet(skill, entry)
  const pendingTechnique = Boolean(
    !done && skill.techCheck?.length && eligibleBest && attemptScore(skill, eligibleBest) === 1 && !met,
  )
  const missing = state === 'bloqueada' && catalog ? missingPrereqs(catalog, skill, progress) : []

  let fraction = 0
  if (done) fraction = 1
  else if (state === 'em_progresso') fraction = clamp01(entryScore(skill, entry))

  let remainingText
  if (state === 'conquistada') {
    remainingText = entry?.achievedAt ? `Conquistada em ${formatDayMonth(entry.achievedAt)}` : 'Conquistada'
  } else if (state === 'aguardando') {
    const who = firstWord(coachName) || 'seu personal'
    remainingText = own ? `Aguardando ${who} validar` : 'Aguardando a sua validação'
  } else if (state === 'bloqueada') {
    remainingText = blockedRemainingText(skill, missing)
  } else if (state === 'disponivel') {
    remainingText = 'Nenhuma tentativa ainda'
  } else {
    remainingText = inProgressRemainingText(skill, entry, eligibleBest, { own, met, pendingTechnique })
  }

  return {
    state,
    hasProgress,
    todayLine,
    criterionText,
    criterionDetail: detail,
    fraction,
    percent: Math.round(fraction * 100),
    remainingText,
    bestText: eligibleBest ? formatAttempt(skill, eligibleBest) : null,
    bestDate: eligibleBest?.date ? formatDayMonth(eligibleBest.date) : null,
    achievedDate: entry?.achievedAt ? formatDayMonth(entry.achievedAt) : null,
    validationText: buildValidationText(skill, entry, state, { own }),
    met,
    pendingTechnique,
    missingPrereqs: missing,
  }
}
