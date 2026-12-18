// Fundação da onda social: separação grátis × Pro (FROZEN). A frente FOTO-PLANO implementa a leitura do plano;
// as outras frentes só chamam useAcesso e usam LIMITES. Nomes e formato não mudam sem a A.N.A.
//
// Planos: 'gratis' (padrão de toda conta, inclusive as que já existem), 'pro' (pessoa) e 'equipe' (personal ou
// academia). Ninguém perde o que já usa: tudo o que existia antes de 18/12/2026 é grátis para sempre.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { entitlementKey, getEntitlementPlan, normalizarPlano } from './store'

export const PLANOS = Object.freeze(['gratis', 'pro', 'equipe'])

// Recurso -> planos que liberam. Recurso que não está aqui é grátis.
export const RECURSOS = Object.freeze({
  'foto-ia': Object.freeze(['pro', 'equipe']),
  'turma-varias': Object.freeze(['equipe']),
  'turma-grande': Object.freeze(['equipe']),
  'desafio-varios': Object.freeze(['equipe']),
})

// Limites do plano grátis (proposta da A.N.A.; preço e o que é pago são decisão do João).
export const LIMITES = Object.freeze({
  turmasPorPersonalGratis: 1,
  pessoasPorTurmaGratis: 30,
  desafiosAtivosPorTurmaGratis: 1,
  fotosIaPorMesPro: 60,
})

const ENTITLEMENT_STALE_MS = 5 * 60_000

export function liberado(recurso, plano) {
  const planos = RECURSOS[recurso]
  if (!planos) return true
  return planos.includes(plano)
}

export function entitlementQueryOptions(queryClient, uid) {
  const key = entitlementKey(uid)
  return {
    queryKey: key,
    queryFn: () => getEntitlementPlan(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid),
    staleTime: ENTITLEMENT_STALE_MS,
    retry: (failureCount, error) => error?.code !== 'unavailable' && failureCount < 1,
  }
}

export function resolverPlanoQuery(uid, query) {
  // Falha ou ausência nunca derrubam o plano grátis: tudo o que já existia continua liberado.
  const plano = query.data ? normalizarPlano(query.data) : 'gratis'
  return {
    plano,
    carregando: Boolean(uid) && Boolean(query.isPending) && !query.isError,
    erro: query.isError ? query.error : null,
    refetch: query.refetch,
  }
}

export function usePlano() {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const queryClient = useQueryClient()
  const query = useQuery(entitlementQueryOptions(queryClient, uid))
  return resolverPlanoQuery(uid, query)
}

// { permitido, plano, carregando }. Lê entitlements/{uid} com cache; ausente ou erro = 'gratis'.
export function useAcesso(recurso) {
  const { plano, carregando } = usePlano()
  return { permitido: liberado(recurso, plano), plano, carregando }
}
