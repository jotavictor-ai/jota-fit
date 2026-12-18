// Persistência de consentimento (aiConsent/{uid}) e contador mensal (aiUsage/{uid}_{YYYY-MM}).
// A foto nunca é gravada no Firestore, Storage ou localStorage.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteDoc, doc, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { LIMITES } from '@/lib/plano/acesso'
import { readCacheFirst } from '@/lib/reads'
import { AI_CONSENT_VERSION } from './config'

export const fotoKeys = {
  consent: (uid) => ['aiConsent', uid],
  usage: (uid, month) => ['aiUsage', uid, month],
}

const FRESH_MS = 2 * 60_000
const retryUnlessOffline = (failureCount, error) => error?.code !== 'unavailable' && failureCount < 1

function consentRef(uid) {
  return doc(db, 'aiConsent', uid)
}

function usageRef(uid, month) {
  return doc(db, 'aiUsage', `${uid}_${month}`)
}

function toConsent(snap) {
  if (!snap || !snap.exists()) return null
  const data = snap.data()
  return {
    version: typeof data?.version === 'string' ? data.version : '',
    acceptedAtMs: typeof data?.acceptedAt?.toMillis === 'function' ? data.acceptedAt.toMillis() : null,
  }
}

function toUsageCount(snap) {
  if (!snap || !snap.exists()) return 0
  const count = Number(snap.data()?.count)
  return Number.isInteger(count) && count >= 0 ? count : 0
}

export async function getAiConsent(uid, onServer) {
  const snap = await readCacheFirst(consentRef(uid), onServer && ((fresh) => onServer(toConsent(fresh))))
  return toConsent(snap)
}

export async function saveAiConsent(uid, version = AI_CONSENT_VERSION) {
  await setDoc(consentRef(uid), { version, acceptedAt: serverTimestamp() })
  return { version, acceptedAtMs: Date.now() }
}

export async function revokeAiConsent(uid) {
  await deleteDoc(consentRef(uid))
}

export async function getAiUsage(uid, month, onServer) {
  const snap = await readCacheFirst(usageRef(uid, month), onServer && ((fresh) => onServer(toUsageCount(fresh))))
  return toUsageCount(snap)
}

// Incrementa o contador mensal de 1 em 1 em transação, respeitando o teto LIMITES.fotosIaPorMesPro.
export async function incrementAiUsage(uid, month) {
  const ref = usageRef(uid, month)
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    const atual = snap.exists() ? Number(snap.data()?.count ?? 0) : 0
    if (atual >= LIMITES.fotosIaPorMesPro) {
      const err = new Error('Você chegou ao limite de fotos analisadas neste mês.')
      err.code = 'foto/limite-mensal'
      throw err
    }
    const proximo = atual + 1
    if (!snap.exists()) {
      tx.set(ref, { uid, month, count: 1, updatedAt: serverTimestamp() })
    } else {
      tx.update(ref, { count: proximo, updatedAt: serverTimestamp() })
    }
    return proximo
  })
}

export function useAiConsent(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  const key = fotoKeys.consent(uid)
  return useQuery({
    queryKey: key,
    queryFn: () => getAiConsent(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid) && enabled,
    staleTime: FRESH_MS,
    retry: retryUnlessOffline,
  })
}

export function useAiUsage(uid, month, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  const key = fotoKeys.usage(uid, month)
  return useQuery({
    queryKey: key,
    queryFn: () => getAiUsage(uid, month, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid && month) && enabled,
    staleTime: FRESH_MS,
    retry: retryUnlessOffline,
  })
}
