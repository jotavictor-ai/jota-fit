import { formatTarget, isAchieved, needsValidation } from '@/lib/skills/model'
import { assistLabel } from '@/lib/training/assist'
import { isDateKey } from '@/lib/training/dates'
import { formatDuration, formatVolume } from '@/lib/training/format'
import { sessionTotals } from '@/lib/training/metrics'

const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
const number = new Intl.NumberFormat('pt-BR')

function storyDate(key) {
  return isDateKey(key) ? dateFormat.format(new Date(key + 'T12:00:00Z')) : ''
}

export function skillStory(skill, entry, context, track) {
  if (!isAchieved(entry)) return null
  const pending = needsValidation(entry, context.coachSince)
  const signed = entry.validatedBy?.technique
  const mark = signed ?? entry.best
  const target = mark ? { ...mark, perSide: skill.target?.perSide } : skill.target
  const label = mark ? (signed ? 'Marca validada' : 'Melhor marca') : 'Critério do degrau'
  const main = { label, value: formatTarget(skill, target) }
  if (skill.kind !== 'hold' && (target?.sets > 1 || target?.perSide)) main.label += ' em repetições'
  const rows = [{ label: pending ? 'XP em validação' : 'XP confirmados', value: skill.xp + ' XP' }]
  const bands = assistLabel(mark?.assist)
  if (bands) rows.push({ label: 'Elástico', value: bands })
  if (track?.short) rows.push({ label: 'Trilha', value: track.short })
  return { label: 'Skill conquistada', title: skill.name, date: storyDate(entry.achievedAt), main, rows, filename: 'jota-fit-' + skill.id + '.png' }
}

export function workoutStory(session) {
  if (session?.status !== 'done') return null
  const totals = session.totals ?? sessionTotals(session.exercises)
  const rows = []
  if (session.durationSec != null) rows.push({ label: 'Duração', value: formatDuration(session.durationSec) })
  if (totals.reps > 0) rows.push({ label: 'Repetições', value: number.format(totals.reps) })
  if (totals.volumeKg > 0) rows.push({ label: 'Volume', value: formatVolume(totals.volumeKg) })
  if (session.prs?.length) rows.push({ label: 'Recordes', value: number.format(session.prs.length) })
  const main = { label: totals.sets === 1 ? 'Série feita' : 'Séries feitas', value: number.format(totals.sets) }
  return { label: 'Treino concluído', title: session.dayName?.trim() || 'Treino', date: storyDate(session.date), main, rows, filename: 'jota-fit-treino-' + session.date + '.png' }
}
