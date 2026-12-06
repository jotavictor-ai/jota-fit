// Gravação no Firestore com o app offline-first: a promessa só resolve quando o servidor confirma,
// mas o cache local já tem o dado. Esperamos um pouco; se não confirmou, está na fila do aparelho.
// 'saved' = confirmado; 'queued' = guardado no aparelho, sobe quando voltar a internet.
// Erro que chega antes do prazo rejeita (ex.: sem permissão); depois do prazo vai para `onLateError`.
export function settleWrite(commit, { ms = 2500, onLateError, onLateSuccess } = {}) {
  let timedOut = false
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      timedOut = true
      resolve('queued')
    }, ms)
    commit.then(
      () => {
        clearTimeout(timer)
        if (timedOut) onLateSuccess?.()
        else resolve('saved')
      },
      (error) => {
        clearTimeout(timer)
        if (timedOut) onLateError?.(error)
        else reject(error)
      },
    )
  })
}
