import { useMemo } from 'react'
import { useInfiniteQuery, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { useMyCoaches } from '@/features/students/queries'
import { loadCatalog } from '@/lib/catalog/catalog'
import { catalogQueryOptions } from '@/lib/catalog/query-options'
import { buildIndex } from '@/lib/catalog/search'
import { listOwnExercises } from '@/lib/exercises'
import { getActiveProgram, getProgram, listAlternatePrograms } from '@/lib/program/programs'
import { applyActiveRefresh } from '@/lib/training/active-state'
import { getActiveSession, getExerciseStats, getHistoryPage, getReportsStats, getSession, getTrainingStats } from '@/lib/training/store'

export const trainingKeys = {
  catalog: ['catalog', 1],
  alternates: (ownerUid) => ['alternatePrograms', ownerUid],
  active: (ownerUid) => ['program', ownerUid, 'active'],
  program: (ownerUid, programId) => ['program', ownerUid, programId],
  own: (uid) => ['ownExercises', uid],
  activeSession: (uid) => ['session', uid, 'active'],
  session: (uid, id) => ['session', uid, id],
  stats: (uid) => ['trainingStats', uid],
  reports: (uid) => ['trainingReports', uid],
  exerciseStats: (uid, exerciseId) => ['exerciseStats', uid, exerciseId],
  history: (uid) => ['sessionHistory', uid],
  writeIssue: (uid) => ['trainingWriteIssue', uid],
  writeStatus: (uid, id) => ['trainingWriteStatus', uid, id],
}

// Resumos do treino: o cache do aparelho responde na hora e o servidor corrige em segundo plano.
const STATS_STALE = 60_000

// Sem rede e sem cópia ('unavailable'): não insiste (a tela diz na hora); volta a tentar quando a rede volta.
const retryUnlessOffline = (failureCount, error) => error?.code !== 'unavailable' && failureCount < 2

// Leitura cobrada por documento: o programa ativo fica 1 minuto em cache entre as telas.
const PROGRAM_STALE = 60_000

export function useCatalog() {
  return useQuery({
    ...catalogQueryOptions,
    queryKey: trainingKeys.catalog,
    queryFn: () => loadCatalog(),
  })
}

export function useActiveProgram(ownerUid, { enabled = true } = {}) {
  return useQuery({
    queryKey: trainingKeys.active(ownerUid),
    queryFn: () => getActiveProgram(ownerUid),
    enabled: Boolean(ownerUid) && enabled,
    staleTime: PROGRAM_STALE,
    retry: retryUnlessOffline,
  })
}

export function useAlternatePrograms(ownerUid, { enabled = true } = {}) {
  return useQuery({
    queryKey: trainingKeys.alternates(ownerUid),
    queryFn: () => listAlternatePrograms(ownerUid),
    enabled: Boolean(ownerUid) && enabled,
    staleTime: PROGRAM_STALE,
    retry: retryUnlessOffline,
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
  return {
    data: value,
    isPending: catalog.isPending,
    isError: catalog.isError || own.isError,
    error: own.error ?? catalog.error,
    ownError: own.isError,
    refetch: catalog.isError && !catalog.data ? catalog.refetch : own.isError ? own.refetch : catalog.refetch,
  }
}

// Tem personal acompanhando? (vínculo ativo ou pausado)
export function useHasCoach() {
  const coaches = useMyCoaches()
  return { ...coaches, links: coaches.data ?? [], hasCoach: (coaches.data ?? []).length > 0 }
}

// ---------- treino registrado (fase 3) ----------

// Sessão em andamento (no máximo uma). Enquanto ela roda, este cache é a cópia em memória.
export function useActiveSession(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  const key = trainingKeys.activeSession(uid)
  return useQuery({
    queryKey: key,
    queryFn: () => getActiveSession(uid, (fresh, basedOn) => applyActiveRefresh(queryClient, key, fresh, basedOn)),
    enabled: Boolean(uid) && enabled,
    staleTime: 30_000,
    refetchOnReconnect: 'always',
    retry: retryUnlessOffline,
  })
}

// Opções da consulta de stats/training (Hoje, relatórios e o painel do personal, um por aluno).
export function trainingStatsQuery(queryClient, uid, enabled = true) {
  const key = trainingKeys.stats(uid)
  return {
    queryKey: key,
    queryFn: () => getTrainingStats(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid) && enabled,
    staleTime: STATS_STALE,
    retry: retryUnlessOffline,
  }
}

export function useTrainingStats(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  return useQuery(trainingStatsQuery(queryClient, uid, enabled))
}

// Relatórios (stats/reports): só /progresso e a tela do aluno leem; o cache do aparelho responde na hora.
export function useReportsStats(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  const key = trainingKeys.reports(uid)
  return useQuery({
    queryKey: key,
    queryFn: () => getReportsStats(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid) && enabled,
    staleTime: STATS_STALE,
    retry: retryUnlessOffline,
  })
}

function exerciseStatsQuery(queryClient, uid, exerciseId, enabled) {
  const key = trainingKeys.exerciseStats(uid, exerciseId)
  return {
    queryKey: key,
    queryFn: () => getExerciseStats(uid, exerciseId, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid && exerciseId) && enabled,
    staleTime: STATS_STALE,
    retry: retryUnlessOffline,
  }
}

export function useExerciseStats(uid, exerciseId, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  return useQuery(exerciseStatsQuery(queryClient, uid, exerciseId, enabled))
}

// Vários exercícios (lista do dia, sessão): 1 leitura por exercício, em paralelo, do cache.
// byId: stats | null (nunca fez) | undefined (carregando ou sem como saber: sem rede e sem cópia).
// statusById: 'pending' | 'error' | 'success'.
export function useExerciseStatsMany(uid, exerciseIds, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  const ids = useMemo(() => [...new Set(exerciseIds)], [exerciseIds])
  return useQueries({
    queries: ids.map((id) => exerciseStatsQuery(queryClient, uid, id, enabled)),
    combine: (results) => ({
      byId: Object.fromEntries(ids.map((id, index) => [id, results[index].data])),
      statusById: Object.fromEntries(ids.map((id, index) => [id, results[index].status])),
      isPending: results.some((result) => result.isPending && result.fetchStatus !== 'idle'),
    }),
  })
}

export function useSession(uid, sessionId, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  const key = trainingKeys.session(uid, sessionId)
  return useQuery({
    queryKey: key,
    queryFn: () => getSession(uid, sessionId, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid && sessionId) && enabled,
    staleTime: STATS_STALE,
    retry: retryUnlessOffline,
  })
}

export function useSessionHistory(uid) {
  return useInfiniteQuery({
    queryKey: trainingKeys.history(uid),
    queryFn: ({ pageParam }) => getHistoryPage(uid, { cursor: pageParam }),
    initialPageParam: null,
    getNextPageParam: (page) => page.cursor ?? undefined,
    enabled: Boolean(uid),
    staleTime: STATS_STALE,
    retry: retryUnlessOffline,
  })
}
