import { replaceEqualDeep } from '@tanstack/react-query'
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

// A leitura remota não pode atropelar um começo, conclusão ou série marcada enquanto esperava.
export function applyActiveRefresh(queryClient, key, fresh, basedOn) {
  const current = queryClient.getQueryData(key)
  if (replaceEqualDeep(current, basedOn) !== current) return false
  queryClient.setQueryData(key, fresh)
  return true
}

export async function readActiveState({ fromCache, fromServer, readKnownEmpty, writeKnownEmpty, onServer }) {
  const cached = await fromCache().then((session) => ({ session }), () => null)
  const serverRead = async () => {
    try {
      return await fromServer()
    } catch (error) {
      if (error.code === 'permission-denied' || error.code === 'unauthenticated') writeKnownEmpty(false)
      throw error
    }
  }
  if (cached?.session) {
    writeKnownEmpty(false)
    if (onServer) {
      serverRead().then((fresh) => {
        if (onServer(fresh, cached.session) !== false) writeKnownEmpty(fresh === null)
      }).catch(() => {})
    }
    return cached.session
  }
  return serverOrCache(async () => {
    const fresh = await serverRead()
    writeKnownEmpty(fresh === null)
    return fresh
  }, () => {
    if (cached && readKnownEmpty()) return null
    throw unavailableError()
  })
}
