import { useQuery, useQueryClient } from '@tanstack/react-query'
import { emptySupplementDay } from '@/lib/supplements/model'
import { getSupplementDay, getSupplementStats, listSupplements } from '@/lib/supplements/store'

export const supplementKeys = {
  list: (uid) => ['supplements', uid],
  day: (uid, date) => ['supplementDay', uid, date],
  stats: (uid) => ['supplementStats', uid],
}

// Sem rede e sem cópia ('unavailable'): não insiste (a tela diz na hora); volta a tentar com a rede.
const retryUnlessOffline = (failureCount, error) => error?.code !== 'unavailable' && failureCount < 2

const FRESH = 60_000

// Itens da pessoa (o dono ou o personal com vínculo ativo): o cache do aparelho na hora.
export function supplementsQuery(queryClient, uid, enabled = true) {
  const key = supplementKeys.list(uid)
  return {
    queryKey: key,
    queryFn: () => listSupplements(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid) && enabled,
    staleTime: FRESH,
    retry: retryUnlessOffline,
  }
}

export function useSupplements(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  return useQuery(supplementsQuery(queryClient, uid, enabled))
}

// As marcações de um dia. null = nada marcado. Sem rede e sem cópia no aparelho: um dia vazio marcado
// `unknown` (dá para marcar: a marcação soma no servidor sem apagar o que outro aparelho marcou). Fica
// "velho" na hora: volta a buscar assim que a rede voltar.
export function supplementDayQuery(queryClient, uid, date) {
  const key = supplementKeys.day(uid, date)
  return {
    queryKey: key,
    queryFn: () =>
      getSupplementDay(uid, date, (fresh) => queryClient.setQueryData(key, fresh)).catch((error) => {
        if (error?.code === 'unavailable') return { ...emptySupplementDay(date), unknown: true }
        throw error
      }),
    staleTime: (query) => (query.state.data?.unknown ? 0 : FRESH),
    retry: retryUnlessOffline,
  }
}

export function useSupplementDay(uid, date, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  return useQuery({ ...supplementDayQuery(queryClient, uid, date), enabled: Boolean(uid && date) && enabled })
}

// stats/supplements: o histórico de cada item (12 meses). O item, o personal e as marcações leem.
export function useSupplementStats(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  const key = supplementKeys.stats(uid)
  return useQuery({
    queryKey: key,
    queryFn: () => getSupplementStats(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid) && enabled,
    staleTime: FRESH,
    retry: retryUnlessOffline,
  })
}
