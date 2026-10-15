// Resumos que ficaram de fora ao concluir (sem internet e sem cópia no aparelho), testado em pending.test.js.
// A sessão grava normalmente; o exerciseStats, o stats/training ou o stats/reports dela é aplicado quando a
// rede voltar.
// Guardado por aparelho (prefixo jotafit:, sair do app apaga).
import { STORAGE_PREFIX } from '../session.js'

const key = (uid) => `${STORAGE_PREFIX}resumos-pendentes:${uid}`

export function readPending(uid, storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(key(uid)) ?? '[]')
    return Array.isArray(list) ? list.filter((entry) => typeof entry?.sessionId === 'string') : []
  } catch {
    return []
  }
}

function writePending(uid, list, storage) {
  try {
    if (list.length) storage?.setItem(key(uid), JSON.stringify(list))
    else storage?.removeItem(key(uid))
  } catch {
    // armazenamento cheio ou bloqueado
  }
}

// Junta com o que já estava pendente para a mesma sessão.
export function mergePending(list, entry) {
  const existing = list.find((item) => item.sessionId === entry.sessionId)
  if (!existing) {
    return [...list, { sessionId: entry.sessionId, exerciseIds: [...new Set(entry.exerciseIds)], training: Boolean(entry.training), reports: Boolean(entry.reports) }]
  }
  return list.map((item) =>
    item === existing
      ? {
          sessionId: item.sessionId,
          exerciseIds: [...new Set([...item.exerciseIds, ...entry.exerciseIds])],
          training: item.training || Boolean(entry.training),
          reports: Boolean(item.reports) || Boolean(entry.reports),
        }
      : item,
  )
}

export function addPending(uid, entry, storage = globalThis.localStorage) {
  if (!entry.exerciseIds.length && !entry.training && !entry.reports) return
  writePending(uid, mergePending(readPending(uid, storage), entry), storage)
}

export function removePending(uid, sessionIds, storage = globalThis.localStorage) {
  writePending(
    uid,
    readPending(uid, storage).filter((entry) => !sessionIds.includes(entry.sessionId)),
    storage,
  )
}
