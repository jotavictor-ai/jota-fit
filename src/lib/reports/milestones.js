// Marcos no Hoje (sem Firebase), testados em milestones.test.js: programa completo N vezes (a cada 4
// ciclos) e sequência de semanas treinando (a cada 4). Um card por vez, sempre com o dado; quem dispensa
// não vê de novo naquele aparelho. Lê só stats/training e o programa ativo (que o Hoje já tem).
import { STORAGE_PREFIX } from '../session.js'
import { addDays, isoWeekKey, weekStart } from '../training/dates.js'
import { streakWeeks } from '../training/stats.js'

export const CYCLE_STEP = 4
export const STREAK_STEP = 4
const DISMISSED_MAX = 30

// Ciclos completos: quantas vezes todos os dias do programa foram feitos (o dia menos feito manda).
// Dia sem exercício não entra (não dá para fazê-lo).
export function programCycles(program, entry) {
  const days = (program?.days ?? []).filter((day) => day.items?.length)
  if (!days.length || !entry?.counts) return 0
  return Math.min(...days.map((day) => entry.counts[day.id] ?? 0))
}

function trainedDates(calendar) {
  return Object.entries(calendar ?? {})
    .flatMap(([month, days]) => days.map((day) => `${month}-${day}`))
    .sort()
}

// Os marcos que valem agora (programa antes de sequência). O id muda a cada marco (e a cada sequência
// nova), então dispensar um não esconde o próximo.
export function milestonesFor({ training, program, today }) {
  const found = []
  const entry = program ? training?.programs?.[program.id] : null
  const cycles = programCycles(program, entry)
  if (cycles >= CYCLE_STEP && cycles % CYCLE_STEP === 0) {
    const sessions = Object.values(entry.counts).reduce((sum, count) => sum + count, 0)
    found.push({ id: `programa:${program.id}:${cycles}`, kind: 'program', cycles, sessions, since: entry.since ?? null, programName: program.name })
  }
  const streak = streakWeeks(training?.calendar, today)
  if (streak >= STREAK_STEP && streak % STREAK_STEP === 0) {
    const dates = trainedDates(training.calendar)
    const thisWeek = weekStart(today)
    // A sequência termina nesta semana (se já treinou nela) ou na passada (a semana ainda não acabou).
    const end = dates.some((date) => date >= thisWeek && date <= today) ? thisWeek : addDays(thisWeek, -7)
    const start = addDays(end, -7 * (streak - 1))
    const inStreak = dates.filter((date) => date >= start && date <= addDays(end, 6))
    found.push({ id: `sequencia:${isoWeekKey(start)}:${streak}`, kind: 'streak', weeks: streak, trainedDays: inStreak.length, since: inStreak[0] ?? start })
  }
  return found
}

export function currentMilestone(args, dismissed = []) {
  return milestonesFor(args).find((milestone) => !dismissed.includes(milestone.id)) ?? null
}

// Dispensados ficam no aparelho (prefixo jotafit:, sair do app apaga).
const key = (uid) => `${STORAGE_PREFIX}marcos-dispensados:${uid}`

export function readDismissed(uid, storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(key(uid)) ?? '[]')
    return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function dismissMilestone(uid, id, storage = globalThis.localStorage) {
  const list = [...readDismissed(uid, storage).filter((item) => item !== id), id].slice(-DISMISSED_MAX)
  try {
    storage?.setItem(key(uid), JSON.stringify(list))
  } catch {
    // armazenamento cheio ou bloqueado: o card some só nesta tela
  }
  return list
}
