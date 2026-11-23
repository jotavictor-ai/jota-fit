import { serverOrCache, unavailableError } from '../reads.js'

const EMPTY_TTL = 24 * 60 * 60 * 1000

// Consultas locais vazias não distinguem "não há sessão" de "nunca consultei".
export function knownEmptyState(uid, { storage, now = Date.now, ttl = EMPTY_TTL } = {}) {
  const key = `jotafit:active-empty:${uid}`
  function device() {
    return storage ?? globalThis.localStorage
  }
  return {
    read() {
      try {
        const stamp = Number(device()?.getItem(key))
        const age = now() - stamp
        return stamp > 0 && age >= 0 && age <= ttl
      } catch {
        return false
      }
    },
    write(empty) {
      try {
        if (empty) device()?.setItem(key, String(now()))
        else device()?.removeItem(key)
      } catch {
        // Persistência indisponível: não presume nada da próxima vez.
      }
    },
  }
}

export async function readActiveState({ fromCache, fromServer, readKnownEmpty, writeKnownEmpty, onServer }) {
  const cached = await fromCache().then((session) => ({ session }), () => null)
  const serverRead = async () => {
    const result = await fromServer()
    writeKnownEmpty(result === null)
    return result
  }
  if (cached?.session) {
    writeKnownEmpty(false)
    if (onServer) serverRead().then(onServer, () => {})
    return cached.session
  }
  return serverOrCache(serverRead, () => {
    if (cached && readKnownEmpty()) return null
    throw unavailableError()
  })
}
