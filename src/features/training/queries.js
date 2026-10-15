import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { useMyCoaches } from '@/features/students/queries'
import { loadCatalog } from '@/lib/catalog/catalog'
import { buildIndex } from '@/lib/catalog/search'
import { listOwnExercises } from '@/lib/exercises'
import { getActiveProgram, getProgram } from '@/lib/program/programs'

export const trainingKeys = {
  catalog: ['catalog', 1],
  active: (ownerUid) => ['program', ownerUid, 'active'],
  program: (ownerUid, programId) => ['program', ownerUid, programId],
  own: (uid) => ['ownExercises', uid],
}

// Leitura cobrada por documento: o programa ativo fica 1 minuto em cache entre as telas.
const PROGRAM_STALE = 60_000

export function useCatalog() {
  return useQuery({
    queryKey: trainingKeys.catalog,
    queryFn: () => loadCatalog(),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  })
}

export function useActiveProgram(ownerUid, { enabled = true } = {}) {
  return useQuery({
    queryKey: trainingKeys.active(ownerUid),
    queryFn: () => getActiveProgram(ownerUid),
    enabled: Boolean(ownerUid) && enabled,
    staleTime: PROGRAM_STALE,
  })
}

export function useProgram(ownerUid, programId, { enabled = true } = {}) {
  return useQuery({
    queryKey: trainingKeys.program(ownerUid, programId),
    queryFn: () => getProgram(ownerUid, programId),
    enabled: Boolean(ownerUid && programId) && enabled,
    staleTime: PROGRAM_STALE,
  })
}

export function useOwnExercises() {
  const { user } = useAuth()
  const uid = user?.uid
  return useQuery({
    queryKey: trainingKeys.own(uid),
    queryFn: () => listOwnExercises(uid),
    enabled: Boolean(uid),
    staleTime: 5 * 60_000,
  })
}

// Catálogo + exercícios próprios, num índice de busca só (os próprios primeiro).
export function useLibrary() {
  const catalog = useCatalog()
  const own = useOwnExercises()
  const value = useMemo(() => {
    if (!catalog.data) return null
    const mine = own.data ?? []
    if (!mine.length) return catalog.data
    const items = [...mine, ...catalog.data.items]
    return { items, byId: new Map(items.map((item) => [item.id, item])), index: buildIndex(items) }
  }, [catalog.data, own.data])
  return { data: value, isPending: catalog.isPending, isError: catalog.isError, error: catalog.error, refetch: catalog.refetch }
}

// Tem personal acompanhando? (vínculo ativo ou pausado)
export function useHasCoach() {
  const coaches = useMyCoaches()
  return { ...coaches, links: coaches.data ?? [], hasCoach: (coaches.data ?? []).length > 0 }
}
