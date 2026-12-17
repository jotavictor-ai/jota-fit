// Resolução dos blocos Skill e Core com base no degrau atual da trilha (usa src/lib/skills/ladder.js).
import { hasBlocks, isTrainingBlock } from '../program/blocks.js'
import { createItem, newId } from '../program/model.js'
import { currentStep } from '../skills/ladder.js'

// Mesmo contrato de src/lib/skills/ladder.js: o último exercício da progressão é o praticado no degrau.
export function skillExerciseId(skill) {
  return skill?.progressions?.findLast((step) => step.exercise)?.exercise ?? null
}

export function makeSkillBlockItem(skill, exercisesById, block, id) {
  if (!skill || !isTrainingBlock(block)) return null
  const exerciseId = skillExerciseId(skill)
  const exercise = exerciseId ? exercisesById.get(exerciseId) : null
  if (!exercise) return null
  const item = createItem({ ...exercise, name: skill.name }, () => id ?? newId('i'))
  const sets = skill.target?.sets ?? 3
  const value = skill.target?.value ?? (skill.kind === 'hold' ? 30 : 8)
  const target = skill.kind === 'hold'
    ? { durationSec: value, restSec: 60 }
    : { repMin: value, repMax: value, restSec: 90 }
  return { ...item, ...target, sets, block, skillId: skill.id }
}

// Dia com blocos precisa consultar trilhas/progresso para acompanhar o degrau atual de Skill e Core.
export function usesDynamicBlocks(day) {
  if (!hasBlocks(day?.items)) return false
  return Boolean(day.ladderTrack || day.items.some((item) => item.block === 'skill' || item.block === 'core'))
}

function trackExerciseIds(catalog, trackId) {
  const ids = new Set()
  for (const skill of catalog?.skills ?? []) {
    if (skill.track !== trackId) continue
    const exId = skillExerciseId(skill)
    if (exId) ids.add(exId)
  }
  return ids
}

function replaceWithStep(item, step, exercisesById, block) {
  if (!step) return item
  const next = makeSkillBlockItem(step, exercisesById, block, item.id)
  if (!next) return item
  if (item.groupId) next.groupId = item.groupId
  if (item.note) next.note = item.note
  if (item.videoUrl) next.videoUrl = item.videoUrl
  return next
}

// Atualiza os itens dos blocos Skill e Core para o degrau atual das trilhas sem sobrescrever trocas manuais.
export function resolveBlockedDay(day, catalog, progress, exercisesById) {
  if (!hasBlocks(day?.items)) return day
  const skillTrack = day.ladderTrack ?? null
  const skillStep = skillTrack ? currentStep(catalog, skillTrack, progress) : null
  const coreStep = currentStep(catalog, 'core', progress)
  const skillTrackEx = skillTrack ? trackExerciseIds(catalog, skillTrack) : new Set()
  const coreTrackEx = trackExerciseIds(catalog, 'core')

  const items = day.items.map((item) => {
    if (item.block === 'skill' && skillTrack && skillTrackEx.has(item.exerciseId)) {
      return replaceWithStep(item, skillStep, exercisesById, 'skill')
    }
    if (item.block === 'core' && coreTrackEx.has(item.exerciseId)) {
      return replaceWithStep(item, coreStep, exercisesById, 'core')
    }
    return item
  })

  return {
    ...day,
    ...(skillStep && { openingSkillId: skillStep.id }),
    items,
  }
}
