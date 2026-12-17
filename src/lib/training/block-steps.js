// Próximo passo por bloco no Hoje (sem Firebase).
// Reutiliza currentStep, formatTarget, formatAttempt, entryScore e criterionMet de src/lib/skills/.
import { BLOCK_META, TRAINING_BLOCKS, hasBlocks } from '../program/blocks.js'
import { formatKg, formatScheme } from '../program/model.js'
import { currentStep } from '../skills/ladder.js'
import { criterionMet, entryScore, formatAttempt, formatTarget } from '../skills/model.js'
import { formatSet } from './format.js'
import { topSet } from './metrics.js'
import { loadProgression } from './progression.js'

function principalItemFor(items, block) {
  const inBlock = (items ?? []).filter((item) => item.block === block)
  if (!inBlock.length) return null
  return inBlock.find((item) => item.ex?.tracking === 'weight_reps') ?? inBlock[0]
}

export function principalBlockExerciseIds(day) {
  if (!hasBlocks(day?.items)) return []
  const ids = []
  for (const block of ['forca', 'musculo']) {
    const item = principalItemFor(day.items, block)
    if (item?.exerciseId && !ids.includes(item.exerciseId)) ids.push(item.exerciseId)
  }
  return ids
}

export function skillRuleText(skill) {
  const target = formatTarget(skill)
  if (!target) return ''
  return skill.kind === 'hold' ? `${target} limpos libera o próximo` : `${target} limpas libera o próximo`
}

export function skillRemainingText(skill, entry) {
  if (!entry?.best) return 'ainda sem tentativa'
  if (criterionMet(skill, entry) || entryScore(skill, entry) >= 1) {
    return entry.status === 'aguardando_tecnica' ? 'falta confirmar a técnica' : 'critério batido'
  }
  const bestSets = entry.best.sets ?? 1
  const bestValue = entry.best.value ?? 0
  const targetSets = skill.target?.sets ?? 1
  const targetValue = skill.target?.value ?? 1
  const missingSets = Math.max(0, targetSets - bestSets)
  const missingValue = Math.max(0, targetValue - bestValue)
  const bestLabel = formatAttempt(skill, entry.best)

  if (missingValue > 0 && missingSets === 0) {
    if (skill.kind === 'hold') return `faltam ${missingValue} s (melhor ${bestLabel})`
    const unit = targetSets > 1 ? 'por série' : missingValue === 1 ? 'rep' : 'reps'
    return `faltam ${missingValue} ${unit} (melhor ${bestLabel})`
  }
  if (missingSets > 0 && missingValue === 0) {
    return `faltam ${missingSets} ${missingSets === 1 ? 'série' : 'séries'} (melhor ${bestLabel})`
  }
  const pct = Math.round(entryScore(skill, entry) * 100)
  return `melhor ${bestLabel} (${pct}%)`
}

function buildSkillStep({ id, day, trackId, skillsView }) {
  const meta = BLOCK_META[id]
  const fallback = (day.items ?? []).find((item) => item.block === id) ?? null
  const catalog = skillsView?.catalog
  const progress = skillsView?.progress ?? { skills: {} }
  const step = catalog && trackId ? currentStep(catalog, trackId, progress) : null

  if (step) {
    const entry = progress.skills?.[step.id]
    return {
      id,
      label: meta.label,
      tone: meta.tone,
      subject: step.name,
      rule: skillRuleText(step),
      status: skillRemainingText(step, entry),
      highlight: false,
      to: `/skills/${step.id}`,
    }
  }
  if (catalog && trackId) {
    return {
      id,
      label: meta.label,
      tone: meta.tone,
      subject: 'Trilha concluída',
      rule: 'Todos os degraus conquistados',
      status: null,
      highlight: false,
      to: '/skills',
    }
  }
  return {
    id,
    label: meta.label,
    tone: meta.tone,
    subject: fallback?.ex?.name ?? 'Sem exercício',
    rule: fallback ? formatScheme(fallback) : meta.description,
    status: null,
    highlight: false,
    to: `/treino/dia/${day.id}`,
  }
}

function buildLiftStep({ id, day, exerciseStatsById }) {
  const meta = BLOCK_META[id]
  const item = principalItemFor(day.items, id)
  if (!item) {
    return {
      id,
      label: meta.label,
      tone: meta.tone,
      subject: 'Sem exercício',
      rule: meta.description,
      status: null,
      highlight: false,
      to: `/treino/dia/${day.id}`,
    }
  }
  const stats = exerciseStatsById?.[item.exerciseId]
  const up = loadProgression({ target: item, lastSets: stats?.last?.sets, tracking: item.ex?.tracking, block: id })
  const top = topSet(stats?.last?.sets)
  if (up) {
    return {
      id,
      label: meta.label,
      tone: meta.tone,
      subject: item.ex.name,
      rule: `Sobe a carga para ${formatKg(up.nextWeightKg)}`,
      status: `bateu ${up.repMax} em todas na última (${formatKg(up.lastWeightKg)})`,
      highlight: true,
      to: `/treino/dia/${day.id}`,
    }
  }
  const ceiling = item.repMax ?? item.repMin
  const rule = item.ex?.tracking === 'weight_reps' && ceiling
    ? `Bateu ${ceiling} em todas: sobe a carga`
    : ceiling
      ? `Bateu ${ceiling} em todas: avança o exercício`
      : formatScheme(item)
  return {
    id,
    label: meta.label,
    tone: meta.tone,
    subject: item.ex.name,
    rule,
    status: top ? `última: ${formatSet(top, item.ex.tracking)}` : formatScheme(item),
    highlight: false,
    to: `/treino/dia/${day.id}`,
  }
}

// Devolve os 4 próximos passos do treino do dia, ou null quando o dia não usa blocos.
export function todayBlockSteps({ day, skillsView = null, exerciseStatsById = {} }) {
  if (!hasBlocks(day?.items)) return null
  return TRAINING_BLOCKS.map((id) => {
    if (id === 'skill') return buildSkillStep({ id, day, trackId: day.ladderTrack, skillsView })
    if (id === 'core') return buildSkillStep({ id, day, trackId: 'core', skillsView })
    return buildLiftStep({ id, day, exerciseStatsById })
  })
}
