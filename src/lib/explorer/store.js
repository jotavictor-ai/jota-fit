// Persistência de users/{uid}/explorer/entrada no Firestore, com fallback silencioso para localStorage.
// Nunca quebra o login nem o app quando as regras de produção na prévia recusam a leitura ou gravação.
import { doc, getDoc, getDocFromServer, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { buildExplorerEntry, clearExplorerStorage, readExplorerStorage } from './storage'

function entryRef(uid) {
  return doc(db, 'users', uid, 'explorer', 'entrada')
}

export async function readExplorerEntry(uid, { storage = globalThis.localStorage, readDoc = getDoc } = {}) {
  if (!uid) return null
  try {
    const snap = await readDoc(entryRef(uid))
    if (snap?.exists?.()) return snap.data()
  } catch {
    // Prévia com regras antigas (permission-denied) ou sem rede: segue com o localStorage.
  }
  const stored = readExplorerStorage(storage)
  return stored?.quiz ? { channel: null, page: null, campaign: null, originAt: null, quiz: stored.quiz } : null
}

// Grava users/{uid}/explorer/entrada uma única vez depois do login.
// Se já existe no servidor, devolve o existente sem sobrescrever.
// Se a gravação for recusada (ex.: prévia sem as regras novas), mantém jf.explorer.v1 no localStorage e devolve
// o payload local para o app seguir exibindo o selo normalmente.
export async function syncExplorerEntry(
  uid,
  {
    isNew = false,
    storage = globalThis.localStorage,
    getServer = getDocFromServer,
    writeDoc = setDoc,
    now = serverTimestamp,
  } = {},
) {
  if (!uid) return { status: 'noop', entry: null }
  const stored = readExplorerStorage(storage)
  const payload = buildExplorerEntry(stored, { isNew })
  if (!payload) return { status: 'noop', entry: null }

  const ref = entryRef(uid)
  try {
    const existing = await getServer(ref)
    if (existing?.exists?.()) {
      return { status: 'exists', entry: existing.data() }
    }
    await writeDoc(ref, { ...payload, createdAt: now() })
    clearExplorerStorage(storage)
    return { status: 'created', entry: payload }
  } catch {
    // Recusa de regra ou falha de rede: não interrompe o login e preserva o localStorage como fallback.
    return { status: 'fallback', entry: payload }
  }
}
