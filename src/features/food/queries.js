import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { loadFoodCatalog } from '@/lib/food/catalog'
import { catalogQueryOptions } from '@/lib/catalog/query-options'
import { emptyDay, recentFoods } from '@/lib/food/day'
import { buildFoodIndex, mergeFoods } from '@/lib/food/search'
import { getBodyStats, getFoodDay, getFoodRange, getNutritionProfile, getNutritionStats, getRecentDays, listFoods, listMeals } from '@/lib/food/store'

export const foodKeys = {
  catalog: ['foodCatalog', 1],
  day: (uid, date) => ['foodDay', uid, date],
  range: (uid, from, to) => ['foodRange', uid, from, to],
  recent: (uid) => ['foodRecent', uid],
  foods: (uid) => ['foods', uid],
  meals: (uid) => ['meals', uid],
  profile: (uid) => ['nutritionProfile', uid],
  body: (uid) => ['bodyStats', uid],
  nutritionStats: (uid) => ['nutritionStats', uid],
}

// Sem rede e sem cópia ('unavailable'): não insiste (a tela diz na hora); volta a tentar com a rede.
const retryUnlessOffline = (failureCount, error) => error?.code !== 'unavailable' && failureCount < 2

const FRESH = 60_000

export function useFoodCatalog() {
  return useQuery({ ...catalogQueryOptions, queryKey: foodKeys.catalog, queryFn: () => loadFoodCatalog() })
}

// Um dia: o cache do aparelho na hora; o servidor corrige em segundo plano. null = nada registrado.
// Sem rede e sem cópia no aparelho: um dia vazio marcado `unknown` (dá para lançar; o lançamento soma no
// servidor). Fica "velho" na hora: volta a buscar assim que a rede voltar.
// A faixa de dias do topo já trouxe o documento: começa dela, sem outra leitura.
// Opções da consulta de um dia (a tela e as ações que precisam do dia carregado antes de mexer nele).
export function foodDayQuery(queryClient, uid, date) {
  const key = foodKeys.day(uid, date)
  return {
    queryKey: key,
    queryFn: () =>
      getFoodDay(uid, date, (fresh) => queryClient.setQueryData(key, fresh)).catch((error) => {
        if (error?.code === 'unavailable') return { ...emptyDay(date), unknown: true }
        throw error
      }),
    staleTime: (query) => (query.state.data?.unknown ? 0 : FRESH),
    retry: retryUnlessOffline,
  }
}

export function useFoodDay(uid, date, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  return useQuery({
    ...foodDayQuery(queryClient, uid, date),
    enabled: Boolean(uid && date) && enabled,
    initialData: () => {
      for (const [rangeKey, range] of queryClient.getQueriesData({ queryKey: ['foodRange', uid] })) {
        const [, , from, to] = rangeKey
        if (!range || date < from || date > to) continue
        if (date in range.days) return range.days[date]
        if (range.complete) return null
      }
      return undefined
    },
    initialDataUpdatedAt: () => {
      const ranges = queryClient.getQueryCache().findAll({ queryKey: ['foodRange', uid] })
      return Math.max(0, ...ranges.map((entry) => entry.state.dataUpdatedAt))
    },
  })
}

// Dias com registro na faixa do topo: { days: { 'YYYY-MM-DD': dia }, complete } (ver getFoodRange).
export function useFoodRange(uid, from, to, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: foodKeys.range(uid, from, to),
    queryFn: async () => {
      const range = await getFoodRange(uid, from, to)
      // Cada dia da faixa vira o cache do dia (abrir outro dia não lê de novo).
      for (const [date, day] of Object.entries(range.days)) {
        if (!queryClient.getQueryData(foodKeys.day(uid, date))) queryClient.setQueryData(foodKeys.day(uid, date), day)
      }
      return range
    },
    enabled: Boolean(uid) && enabled,
    staleTime: FRESH,
    retry: retryUnlessOffline,
  })
}

// Recentes: os últimos 7 dias com registro, do mais novo para o mais antigo.
export function useRecentFoods(uid) {
  return useQuery({
    queryKey: foodKeys.recent(uid),
    queryFn: async () => recentFoods(await getRecentDays(uid, 7)),
    enabled: Boolean(uid),
    staleTime: 5 * FRESH,
    retry: retryUnlessOffline,
  })
}

export function useOwnFoods(uid) {
  return useQuery({ queryKey: foodKeys.foods(uid), queryFn: () => listFoods(uid), enabled: Boolean(uid), staleTime: 5 * FRESH, retry: retryUnlessOffline })
}

export function useMeals(uid) {
  return useQuery({ queryKey: foodKeys.meals(uid), queryFn: () => listMeals(uid), enabled: Boolean(uid), staleTime: 5 * FRESH, retry: retryUnlessOffline })
}

export function useNutritionProfile(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  const key = foodKeys.profile(uid)
  return useQuery({
    queryKey: key,
    queryFn: () => getNutritionProfile(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid) && enabled,
    staleTime: FRESH,
    retry: retryUnlessOffline,
  })
}

export function useBodyStats(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  const key = foodKeys.body(uid)
  return useQuery({
    queryKey: key,
    queryFn: () => getBodyStats(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid) && enabled,
    staleTime: FRESH,
    retry: retryUnlessOffline,
  })
}

// Aderência da dieta (stats/nutrition): relatórios e painel do personal. Um documento por pessoa.
export function nutritionStatsQuery(queryClient, uid, enabled = true) {
  const key = foodKeys.nutritionStats(uid)
  return {
    queryKey: key,
    queryFn: () => getNutritionStats(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid) && enabled,
    staleTime: FRESH,
    retry: retryUnlessOffline,
  }
}

export function useNutritionStats(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  return useQuery(nutritionStatsQuery(queryClient, uid, enabled))
}

// Catálogo + alimentos da pessoa num índice de busca só.
export function useFoodLibrary(uid) {
  const catalog = useFoodCatalog()
  const own = useOwnFoods(uid)
  const data = useMemo(() => {
    if (!catalog.data) return null
    const items = mergeFoods(catalog.data, own.data ?? [])
    return { items, index: buildFoodIndex(items), byId: new Map(items.map((item) => [item.id, item])) }
  }, [catalog.data, own.data])
  return { data, own, isPending: catalog.isPending, isError: catalog.isError, error: catalog.error, refetch: catalog.refetch }
}
