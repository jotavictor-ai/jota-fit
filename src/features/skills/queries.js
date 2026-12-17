import { useEffect, useMemo } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { useMyCoaches } from '@/features/students/queries'
import { getStudentLink } from '@/lib/coach'
import { catalogQueryOptions } from '@/lib/catalog/query-options'
import { toMillis } from '@/lib/invite-model'
import { STORAGE_PREFIX } from '@/lib/session'
import { useExplorerEntry } from '@/lib/explorer/queries'
import { loadSkills } from '@/lib/skills/catalog'
import { withTestStart } from '@/lib/skills/ladder'
import { deriveStates, pendingValidations, progressSummary, progressionTargets, recommendNext } from '@/lib/skills/model'
import { getSkillProgress } from '@/lib/skills/store'
import { localDateKey } from '@/lib/training/dates'
import { useOnline } from '@/lib/use-online'
import { firstName } from '@/lib/utils'

export const skillKeys = {
  catalog: ['skillsCatalog', 2],
  progress: (uid) => ['skillProgress', uid],
}

// Sem rede e sem cópia ('unavailable'): não insiste (a tela diz na hora); volta a tentar com a rede.
const retryUnlessOffline = (failureCount, error) => error?.code !== 'unavailable' && failureCount < 2

// Na v2, cada arquivo já traz a sequência de treino, inclusive os ramos de nível menor no fim.
function orderByTrail(catalog) {
  if (catalog.version !== 2) return catalog
  const byTrack = new Map(catalog.tracks.map((track) => [track.id, []]))
  for (const skill of catalog.skills) byTrack.get(skill.track).push(skill)
  return { ...catalog, byTrack }
}

export function useSkillsCatalog({ enabled = true } = {}) {
  return useQuery({ ...catalogQueryOptions, queryKey: skillKeys.catalog, queryFn: () => loadSkills(), select: orderByTrail, enabled })
}

// O mapa de uma pessoa (o dono ou o personal com vínculo ativo): o cache do aparelho na hora.
export function skillProgressQuery(queryClient, uid, enabled = true) {
  const key = skillKeys.progress(uid)
  return {
    queryKey: key,
    queryFn: () => getSkillProgress(uid, (fresh) => queryClient.setQueryData(key, fresh)),
    enabled: Boolean(uid) && enabled,
    staleTime: 60_000,
    retry: retryUnlessOffline,
  }
}

export function useSkillProgress(uid, { enabled = true } = {}) {
  const queryClient = useQueryClient()
  return useQuery(skillProgressQuery(queryClient, uid, enabled))
}

// Desde quando a pessoa tem personal: o dia do vínculo ativo mais antigo. O que ela conquistou depois espera
// a validação; antes, valeu a palavra dela.
export function coachContext(links) {
  const active = (links ?? []).filter((link) => link.status === 'active')
  let since = null
  let name = null
  for (const link of active) {
    // Vínculo recém-criado neste aparelho (data do servidor ainda pendente): hoje.
    const day = localDateKey(toMillis(link.createdAt) ?? undefined)
    if (!since || day < since) {
      since = day
      name = firstName(link.personalName)
    }
  }
  return { coachSince: since, coachName: name }
}

// O mapa visto por alguém: estados, resumo (nível, XP), a próxima recomendada e os exercícios de progressão.
export function buildSkillsView(catalog, progress, context) {
  const states = deriveStates(catalog, progress, context)
  return {
    catalog,
    progress,
    context,
    states,
    summary: progressSummary(catalog, states),
    next: recommendNext(catalog, states, progress?.start),
    targets: progressionTargets(catalog, states),
  }
}

// Desde quando tem personal, guardado no aparelho (sair do app apaga): na academia com sinal ruim, a consulta dos
// vínculos pode demorar, e o mapa abre na hora com o que se sabia da última vez.
const contextKey = (uid) => `${STORAGE_PREFIX}skills-personal:${uid}`

function readStoredContext(uid) {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(contextKey(uid)) ?? 'null')
    return value && typeof value === 'object' && 'coachSince' in value ? value : null
  } catch {
    return null
  }
}

// O mapa da própria pessoa. `view` só existe com o catálogo, o mapa e os vínculos conhecidos (sem eles, uma
// conquista esperando o personal apareceria como valendo e depois mudaria): da consulta ou, enquanto ela não
// volta, do que ficou guardado no aparelho.
export function useOwnSkills({ enabled = true } = {}) {
  const { user } = useAuth()
  const online = useOnline()
  const uid = user?.uid
  const catalog = useSkillsCatalog({ enabled })
  const progress = useSkillProgress(uid, { enabled })
  // Degrau de início do teste de 1 minuto (só leitura: mapa, Hoje e recomendação começam por ele).
  const testStart = useExplorerEntry(uid, { enabled }).data?.quiz?.start ?? null
  const coaches = useMyCoaches()
  const stored = useMemo(() => (uid ? readStoredContext(uid) : null), [uid])
  const fresh = useMemo(() => (coaches.data ? coachContext(coaches.data) : null), [coaches.data])
  const context = fresh ?? stored

  useEffect(() => {
    if (!fresh || !uid) return
    try {
      globalThis.localStorage?.setItem(contextKey(uid), JSON.stringify(fresh))
    } catch {
      // armazenamento bloqueado: segue sem guardar
    }
  }, [fresh, uid])

  const view = useMemo(
    () => (catalog.data && progress.data && context
      ? buildSkillsView(catalog.data, withTestStart(progress.data, testStart), context)
      : null),
    [catalog.data, progress.data, context, testStart],
  )
  const failed = catalog.error ?? progress.error ?? (context ? null : coaches.error)
  return {
    view,
    // A parte pública da trilha pode abrir mesmo sem uma cópia do progresso ou dos vínculos.
    offlineCatalog: !view && (!online || failed?.code === 'unavailable') ? catalog.data : null,
    uid,
    isPending: !view && !failed,
    error: failed,
    refetch: () => (catalog.isError ? catalog.refetch() : !context && coaches.isError ? coaches.refetch() : progress.refetch()),
  }
}

// O mapa de um aluno, visto pelo personal: o vínculo (desde quando ele acompanha) e o documento do aluno.
// Mesma chave do vínculo que a tela do aluno usa (um cache só).
export function useStudentSkills(alunoId, { enabled = true } = {}) {
  const { user } = useAuth()
  const link = useQuery({
    queryKey: ['student', user.uid, alunoId],
    queryFn: () => getStudentLink(user.uid, alunoId),
    enabled: Boolean(alunoId) && enabled,
  })
  const active = link.data?.status === 'active'
  const catalog = useSkillsCatalog({ enabled })
  const progress = useSkillProgress(alunoId, { enabled: enabled && active })
  const createdAt = link.data?.createdAt
  const context = useMemo(() => (createdAt ? { coachSince: localDateKey(toMillis(createdAt) ?? undefined), coachName: null } : null), [createdAt])
  const view = useMemo(
    () => (catalog.data && progress.data && context ? buildSkillsView(catalog.data, progress.data, context) : null),
    [catalog.data, progress.data, context],
  )
  const failed = link.error ?? catalog.error ?? progress.error
  return {
    link,
    view,
    active,
    isPending: !view && !failed && (link.isPending || active),
    error: failed,
    refetch: () => (link.isError ? link.refetch() : catalog.isError ? catalog.refetch() : progress.refetch()),
  }
}

// Painel do personal: quantas skills cada aluno ativo espera validar (1 leitura por aluno, do cache primeiro).
// uid → número; sem saber ainda (carregando, sem rede), o aluno fica de fora (o selo não aparece).
export function usePendingSkillCounts(links) {
  const queryClient = useQueryClient()
  const catalog = useSkillsCatalog({ enabled: links.length > 0 })
  return useQueries({
    queries: links.map((link) => skillProgressQuery(queryClient, link.alunoId)),
    combine: (results) => {
      if (!catalog.data) return {}
      return Object.fromEntries(
        links.flatMap((link, index) => {
          if (!results[index].isSuccess) return []
          const since = localDateKey(toMillis(link.createdAt) ?? undefined)
          return [[link.alunoId, pendingValidations(catalog.data, results[index].data, since).length]]
        }),
      )
    },
  })
}
