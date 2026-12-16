// Hooks do Explorer no app (leitura da entrada e sincronização silenciosa após o login).
import { useEffect, useMemo, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  isNewAccount,
  pickEffectiveQuiz,
  placementStartByTrack,
  placementStartSet,
  readExplorerStorage,
} from './storage'
import { readExplorerEntry, syncExplorerEntry } from './store'

export const explorerKeys = {
  entry: (uid) => ['explorerEntry', uid],
}

export function useExplorerEntry(uid, { enabled = true } = {}) {
  return useQuery({
    queryKey: explorerKeys.entry(uid),
    queryFn: () => readExplorerEntry(uid),
    enabled: Boolean(uid) && enabled,
    staleTime: 5 * 60_000,
    retry: false,
  })
}

// Chamado dentro de AuthProvider assim que o perfil da conta carrega.
// Roda uma vez por uid nesta sessão; qualquer recusa do Firestore é silenciosa.
export function useExplorerSync(user, profile) {
  const queryClient = useQueryClient()
  const syncedUid = useRef(null)
  const uid = user?.uid ?? null
  const isNew = isNewAccount(profile)
  const ready = Boolean(uid && profile)

  useEffect(() => {
    if (!ready || syncedUid.current === uid) return
    syncedUid.current = uid
    let active = true
    syncExplorerEntry(uid, { isNew }).then(({ status, entry }) => {
      if (!active || !entry || status === 'noop') return
      queryClient.setQueryData(explorerKeys.entry(uid), (current) => current ?? entry)
    })
    return () => {
      active = false
    }
  }, [ready, uid, isNew, queryClient])
}

// Degraus sugeridos pelo teste para a própria conta logada (para o selo no mapa e na página da skill).
export function useOwnExplorerPlacement() {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const remote = useExplorerEntry(uid)
  const local = useMemo(() => readExplorerStorage(), [])

  return useMemo(() => {
    const quiz = pickEffectiveQuiz(remote.data, local)
    const startByTrack = placementStartByTrack(quiz)
    const startIds = placementStartSet(quiz)
    return {
      quiz,
      startByTrack,
      startIds,
      isPlacementStart: (skillId) => startIds.has(skillId),
      startForTrack: (trackId) => startByTrack[trackId] ?? null,
    }
  }, [remote.data, local])
}
