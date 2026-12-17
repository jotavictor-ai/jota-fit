import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { doc, getDocFromCache, getDocFromServer } from 'firebase/firestore'
import { useSkillProgress, useSkillsCatalog } from '@/features/skills/queries'
import { loadCatalog } from '@/lib/catalog/catalog'
import { db } from '@/lib/firebase'
import { serverOrCache } from '@/lib/reads'
import { loadSkills } from '@/lib/skills/catalog'
import { hasBlocks } from '@/lib/program/blocks'
import { resolveBlockedDay, usesDynamicBlocks } from '@/lib/plans/resolve'
import { hasPlannedExercises, resolveLadderDay, usesLadderDay, withTestStart } from '@/lib/skills/ladder'
import { useExplorerEntry } from '@/lib/explorer/queries'
import { readExplorerEntry } from '@/lib/explorer/store'
import { localDateKey } from '@/lib/training/dates'
import { createSession } from '@/lib/training/session'
import { createSessionDoc, getExerciseStatsMany, newSessionId } from '@/lib/training/store'
import { settleWrite } from '@/lib/writes'
import { trainingKeys } from './queries'
import { reconcileLateSessionWrite } from './late-write'

// Null confirma que não há sessão em andamento, inclusive quando a consulta usou o cache.
export function canStartWorkout(active, program, day) {
  return active?.status === 'success' && active.data === null && program.status === 'success' && hasPlannedExercises(day)
}

function needsSkillResolution(day) {
  return hasBlocks(day?.items) ? usesDynamicBlocks(day) : usesLadderDay(day)
}

function resolveDay(day, catalog, progress, exercisesById) {
  if (hasBlocks(day?.items)) return resolveBlockedDay(day, catalog, progress, exercisesById)
  return resolveLadderDay(day, catalog, progress, exercisesById)
}

// A prévia acompanha as conquistas locais. Dias antigos abrem sem consultar catálogo nem progresso.
export function useDayPreview(uid, savedDay) {
  const enabled = needsSkillResolution(savedDay)
  const skills = useSkillsCatalog({ enabled })
  const progress = useSkillProgress(uid, { enabled })
  const testStart = useExplorerEntry(uid, { enabled }).data?.quiz?.start ?? null
  const exercises = useQuery({
    queryKey: trainingKeys.catalog, queryFn: () => loadCatalog(), enabled, staleTime: Infinity, gcTime: Infinity,
  })
  const day = useMemo(() => {
    if (!enabled) return savedDay
    if (!skills.data || !progress.data || !exercises.data) return null
    return resolveDay(savedDay, skills.data, withTestStart(progress.data, testStart), exercises.data.byId)
  }, [enabled, savedDay, skills.data, progress.data, exercises.data, testStart])
  const failed = enabled && [skills, progress, exercises].find((query) => query.isError)
  return { day, error: failed?.error, retry: failed?.refetch }
}

// Releia no início da sessão, inclusive depois de uma conquista em outro aparelho.
// Na academia sem sinal, o mesmo documento no cache inclui as gravações locais pendentes.
export async function resolveDayAtStart(uid, day) {
  if (!needsSkillResolution(day)) return day
  const ref = doc(db, 'users', uid, 'skills', 'progress')
  const [catalog, exercises, snap, entry] = await Promise.all([
    loadSkills(), loadCatalog(), serverOrCache(() => getDocFromServer(ref), () => getDocFromCache(ref)),
    readExplorerEntry(uid).catch(() => null),
  ])
  return resolveDay(day, catalog, withTestStart({ skills: snap.get('skills') ?? {} }, entry?.quiz?.start), exercises.byId)
}

export async function startDaySession({ uid, program, savedDay, queryClient, retroDate }) {
  const day = await resolveDayAtStart(uid, savedDay)
  if (!day.items.length) throw new Error('Você concluiu essa trilha. Escolha outro exercício para o dia.')
  const statsById = await getExerciseStatsMany(uid, day.items.map((item) => item.exerciseId))
  for (const [id, stats] of Object.entries(statsById)) queryClient.setQueryData(trainingKeys.exerciseStats(uid, id), stats)
  const key = trainingKeys.activeSession(uid)
  const active = queryClient.getQueryData(key)
  if (active) return active
  if (active !== null) throw new Error('Abra o dia de novo para confirmar se há um treino em andamento.')
  const now = Date.now()
  const id = newSessionId(uid)
  const session = { ...createSession({ program, day, statsById, date: retroDate ?? localDateKey(now), retro: Boolean(retroDate), now }), id, activeLock: true }
  await settleWrite(createSessionDoc(uid, id, session), {
    ms: 600,
    onLateError: (error) => reconcileLateSessionWrite({ queryClient, uid, sessionId: id, operation: 'start', error }),
  })
  queryClient.setQueryData(key, session)
  return session
}
