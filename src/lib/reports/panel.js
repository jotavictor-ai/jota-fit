// Painel do personal (sem Firebase), testado em panel.test.js. Um card por aluno ativo montado só com o
// vínculo (coachLinks), stats/training e stats/nutrition: nada de varrer sessões de aluno.
import { daysBetween, weekDays } from '../training/dates.js'
import { weekOverview } from '../training/stats.js'
import { weekAdherence } from './nutrition.js'

export const MISSING_AFTER_DAYS = 5

// Dias sem treinar: desde o último treino ou, quem nunca treinou, desde que entrou (vínculo).
export function idleDays(training, sinceDate, today) {
  const last = training?.lastSession?.date
  if (last) return Math.max(0, daysBetween(last, today))
  return sinceDate ? Math.max(0, daysBetween(sinceDate, today)) : null
}

// "hoje", "ontem", "há 3 dias".
export function daysAgoLabel(days) {
  if (days == null) return null
  if (days <= 0) return 'hoje'
  if (days === 1) return 'ontem'
  return `há ${days} dias`
}

// Card do aluno. `sinceDate`: data local em que o vínculo nasceu. Resumos: null = ainda não existe;
// undefined = não deu para ler agora (sem rede e sem cópia): o card não acusa "sumiu" sem saber.
export function studentSummary({ link, sinceDate, training, nutrition, today }) {
  const known = training !== undefined
  const week = weekOverview(training ?? null, weekDays(today), today)
  const last = training?.lastSession ?? null
  const idle = known ? idleDays(training, sinceDate, today) : null
  return {
    id: link.alunoId,
    name: link.alunoName ?? '',
    photoURL: link.alunoPhotoURL ?? null,
    known,
    week: {
      days: week.days,
      sessions: week.sessions,
      // Dias do programa do último treino (o denominador "3/4"); desconhecido: só o número.
      planned: last ? (training?.programs?.[last.programId]?.days ?? null) : null,
    },
    diet: nutrition === undefined ? null : weekAdherence(nutrition, today),
    last: last && { date: last.date, dayName: last.dayName, ago: Math.max(0, daysBetween(last.date, today)) },
    idle,
    missing: idle != null && idle >= MISSING_AFTER_DAYS,
  }
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' })

// Sumidos primeiro; depois, e dentro de cada grupo, por nome.
export function sortStudents(list) {
  return [...list].sort((a, b) => (a.missing !== b.missing ? (a.missing ? -1 : 1) : collator.compare(a.name, b.name)))
}
