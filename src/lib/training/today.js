// Treino de hoje (sem Firebase), testado em today.test.js.
// Sessão em andamento tem prioridade ("Continuar treino"). Senão, o dia seguinte ao da última sessão
// dentro do programa ativo (circular). Programa trocado, dia apagado ou nenhuma sessão: o primeiro dia.

export function nextDay(program, lastSession) {
  const days = program?.days ?? []
  if (!days.length) return null
  if (!lastSession || lastSession.programId !== program.id) return days[0]
  const index = days.findIndex((day) => day.id === lastSession.dayId)
  if (index < 0) return days[0]
  return days[(index + 1) % days.length]
}

// { kind: 'continue', session } | { kind: 'day', day, doneToday } | { kind: 'none' }
// `doneToday`: a última sessão foi hoje (o card mostra o feito e o próximo).
export function todayPlan({ program, stats, activeSession, today }) {
  if (activeSession) return { kind: 'continue', session: activeSession }
  const day = nextDay(program, stats?.lastSession)
  if (!day) return { kind: 'none' }
  const last = stats?.lastSession
  const doneToday = last && last.date === today ? last : null
  return { kind: 'day', day, doneToday }
}
