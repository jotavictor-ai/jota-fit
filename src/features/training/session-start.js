// Null é ausência confirmada pela consulta, não um resultado ainda desconhecido.
// Uma resposta válida do cache continua permitindo iniciar sem conexão.
export function canStartWorkout(active, program, day) {
  return active?.status === 'success' && active.data === null && program.status === 'success' && Boolean(day?.items?.length)
}
