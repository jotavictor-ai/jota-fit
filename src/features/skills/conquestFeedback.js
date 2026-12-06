import { isAchieved, levelInfo, needsValidation, storedSummary, unlocksOf } from '@/lib/skills/model'

export function conquestFeedback(catalog, progress, context, skill, next, xp) {
  if (isAchieved(progress.skills[skill.id]) || !isAchieved(next)) return null
  return {
    skill,
    track: catalog.trackById.get(skill.track),
    pending: needsValidation(next, context.coachSince),
    before: levelInfo(storedSummary(catalog, progress, context).xp),
    after: levelInfo(xp),
    unlocks: unlocksOf(catalog, skill.id, progress),
  }
}
