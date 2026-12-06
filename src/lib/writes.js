// Gravação no Firestore com o app offline-first: a promessa só resolve quando o servidor confirma,
// mas o cache local já tem o dado. Esperamos um pouco; se não confirmou, está na fila do aparelho.
// 'saved' = confirmado; 'queued' = guardado no aparelho, sobe quando voltar a internet.
// Erro que chega antes do prazo rejeita (ex.: sem permissão); depois do prazo vai para `onLateError`.
const queuedWrites = new Set()
const queueListeners = new Set()

export function getQueuedWriteCount() {
  return queuedWrites.size
}

export function subscribeQueuedWrites(listener) {
  queueListeners.add(listener)
  return () => queueListeners.delete(listener)
}

function changeQueue(token, add) {
  if (add) queuedWrites.add(token)
  else queuedWrites.delete(token)
  for (const listener of queueListeners) listener()
}

export function settleWrite(commit, { ms = 2500, onLateError, onLateSuccess } = {}) {
  let timedOut = false
  const token = {}
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      timedOut = true
      changeQueue(token, true)
      resolve('queued')
    }, ms)
    commit.then(
      () => {
        clearTimeout(timer)
        if (timedOut) {
          changeQueue(token, false)
          onLateSuccess?.()
        }
        else resolve('saved')
      },
      (error) => {
        clearTimeout(timer)
        if (timedOut) {
          changeQueue(token, false)
          onLateError?.(error)
        }
        else reject(error)
      },
    )
  })
}
