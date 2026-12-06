// Treino de hoje (sem Firebase), testado em today.test.js.
// Sessão em andamento tem prioridade ("Continuar treino"). Senão, o dia seguinte ao da última sessão
// dentro do programa ativo (circular). Programa trocado, dia apagado ou nenhuma sessão: o primeiro dia.

import { isAlternateProgram } from '../program/alternates.js'

export function nextDay(program, lastSession) {
  const days = program?.days ?? []
  if (!days.length) return null
  if (!lastSession || lastSession.programId !== program.id) return days[0]
  const index = days.findIndex((day) => day.id === lastSession.dayId)
  if (index < 0) return days[0]
  return days[(index + 1) % days.length]
}

function lastForRotation(program, stats) {
  const last = stats?.lastSession
  if (!program || !isAlternateProgram(last?.programId)) return last
  const own = stats?.programs?.[program.id]?.lastCompleted
  const recent = stats?.recent?.find((item) => item.programId === program.id)
  if (recent && (!own || recent.date >= own.date)) return recent
  if (own) return own
  // Legacy connector writes may not include lastCompleted. Existing main day IDs remain independent.
  const entries = (program.days ?? []).flatMap((day) => {
    const found = stats?.lastByDay?.[day.id]
    return found ? [{ ...found, dayId: day.id, dayName: day.name, programId: program.id }] : []
  })
  return entries.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0]
}

// { kind: 'continue', session } | { kind: 'day', day, doneToday } | { kind: 'none' }
// `doneToday`: a última sessão foi hoje (o card mostra o feito e o próximo).
export function todayPlan({ program, stats, activeSession, today }) {
  if (activeSession) return { kind: 'continue', session: activeSession }
  const day = nextDay(program, lastForRotation(program, stats))
  if (!day) return { kind: 'none' }
  const last = stats?.lastSession
  const doneToday = last && last.date === today ? last : null
  return { kind: 'day', day, doneToday }
}

export function resolveTodayTraining({ active, program, stats, today }) {
  if (active.data) return { kind: 'continue', session: active.data }
  if (active.isError) return { kind: 'error-session', error: active.error }
  if (!active.isSuccess || active.data !== null) return { kind: 'loading-session' }
  if (program.isError) return { kind: 'error-program', error: program.error }
  if (!program.isSuccess) return { kind: 'loading-training' }
  if (!program.data?.days?.length) return { kind: 'none' }
  if (stats.data === undefined) {
    return stats.isError ? { kind: 'error-stats', error: stats.error } : { kind: 'loading-training' }
  }
  return todayPlan({ program: program.data, stats: stats.data, activeSession: null, today })
}
