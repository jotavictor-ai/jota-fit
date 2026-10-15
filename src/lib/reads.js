import { getDoc, getDocFromCache } from 'firebase/firestore'

// Leitura com sinal ruim: o servidor tem um prazo; sem rede (ou passou do prazo), vale o cache do aparelho.
// Sem os dois: erro 'unavailable', sem esperar o servidor pendurado (o SDK pode levar ~10 s para desistir).
// Offline, o getDoc do SDK recusa até documento que o cache sabe que não existe: por isso o erro
// 'unavailable' do servidor também cai para o cache.

export const SERVER_WAIT_MS = 2500

const TIMEOUT = Symbol('timeout')

export function unavailableError() {
  const error = new Error('Sem conexão e sem cópia neste aparelho.')
  error.code = 'unavailable'
  return error
}

export async function serverOrCache(serverRead, cacheRead, ms = SERVER_WAIT_MS) {
  const server = serverRead()
  const settled = server.then(
    (value) => ({ value }),
    (error) => ({ error }),
  )
  let timer
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(TIMEOUT), ms)
  })
  const first = await Promise.race([settled, timeout])
  clearTimeout(timer)
  if (first !== TIMEOUT) {
    if (!first.error) return first.value
    if (first.error.code !== 'unavailable') throw first.error
  }
  try {
    return await cacheRead()
  } catch {
    throw unavailableError()
  }
}

// Mostrar: o que o aparelho já tem, na hora; em paralelo o servidor confere e `onServer` recebe a
// versão nova. Sem cópia no aparelho: servidor com prazo, como serverOrCache.
export async function readCacheFirst(ref, onServer, { fromCache = getDocFromCache, fromServer = getDoc } = {}) {
  let cached
  try {
    cached = await fromCache(ref)
  } catch {
    cached = null
  }
  if (cached) {
    if (onServer) {
      fromServer(ref)
        .then((snap) => {
          if (!snap.metadata.fromCache) onServer(snap)
        })
        .catch(() => {})
    }
    return cached
  }
  return serverOrCache(
    () => fromServer(ref),
    () => fromCache(ref),
  )
}
