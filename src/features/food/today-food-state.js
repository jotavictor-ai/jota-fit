// Um dia offline pode ter lançamentos locais, mas não um total completo.
// null vindo de uma leitura bem-sucedida é distinto de dados não carregados.
export function todayFoodReadState(query) {
  if (query.data?.unknown) return 'unavailable'
  if (query.isError) return query.data != null ? 'cached' : 'unavailable'
  if (query.data !== undefined) return 'ready'
  if (query.fetchStatus === 'paused') return 'unavailable'
  return 'loading'
}
