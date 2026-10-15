import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { getIntake } from '@/lib/intake/store'

export const intakeKeys = {
  doc: (uid) => ['intake', uid],
}

// Sem rede e sem cópia ('unavailable'): não insiste (a tela diz na hora); volta a tentar com a rede.
const retryUnlessOffline = (failureCount, error) => error?.code !== 'unavailable' && failureCount < 2

// A ficha de uma pessoa (o dono ou o personal com vínculo ativo): cache do aparelho primeiro.
// null = ainda não respondeu (o servidor ou o cache sabem que não existe).
export function intakeQuery(queryClient, uid, enabled = true) {
  const key = intakeKeys.doc(uid)
  return {
    queryKey: key,
    queryFn: () => getIntake(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid) && enabled,
    staleTime: 60_000,
    retry: retryUnlessOffline,
  }
}

export function useIntake(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  return useQuery(intakeQuery(queryClient, uid, enabled))
}

// Painel do personal: quem ainda não respondeu a ficha (1 leitura por aluno ativo, do cache primeiro).
// uid → 'done' | 'missing'; sem saber ainda (carregando, sem rede): fica de fora (o selo não aparece).
export function useIntakeStatus(uids) {
  const queryClient = useQueryClient()
  return useQueries({
    queries: uids.map((uid) => intakeQuery(queryClient, uid)),
    combine: (results) =>
      Object.fromEntries(
        uids.flatMap((uid, index) => (results[index].isSuccess ? [[uid, results[index].data ? 'done' : 'missing']] : [])),
      ),
  })
}
