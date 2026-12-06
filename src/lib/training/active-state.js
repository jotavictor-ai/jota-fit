import { replaceEqualDeep } from '@tanstack/react-query'
import { serverOrCache, unavailableError } from '../reads.js'

export { knownEmptyState } from '../reads.js'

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
