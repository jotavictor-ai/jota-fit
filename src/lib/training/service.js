// Concluir, editar e excluir sessão: lê os resumos (servidor primeiro; sem rede, o cache), calcula com as
// funções puras e grava tudo num batch só (offline vai para a fila do aparelho do mesmo jeito): a sessão,
// exerciseStats, stats/training e stats/reports (relatórios).
import { waitForPendingWrites } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { applyToReports, editReports, removeFromReports } from '@/lib/reports/training'
import { localDateKey } from './dates'
import { reconcileServerStats } from './server-reconcile'
import { addPending, readPending, removePending } from './pending'
import { exercisesById, finishSession, withRecords } from './session'
import { recordPresence } from '@/lib/turma/presence'
import {
  applyEditToTrainingStats,
  applyToExerciseStats,
  applyToTrainingStats,
  bestBefore,
  previousForDay,
  removeFromExerciseStats,
  removeFromTrainingStats,
} from './stats'
import {
  commitDeletedSession,
  commitFinishedSession,
  commitRepair,
  getExerciseStatsFresh,
  getFromServer,
  getRecalcContext,
  getReportsStatsFresh,
  getTrainingStatsFresh,
} from './store'

const hasDone = (sets) => sets.some((set) => set.done)

// Resumos para gravar. Desconhecido (sem rede e sem cópia) fica marcado: nunca vira "não existe",
// senão a gravação apagaria o histórico que está no servidor.
async function readStatsForWrite(uid, ids) {
  const known = (promise) =>
    promise.then(
      (value) => ({ value }),
      () => ({ unknown: true }),
    )
  const [exercises, training, reports] = await Promise.all([
    Promise.allSettled(ids.map((id) => getExerciseStatsFresh(uid, id))),
    known(getTrainingStatsFresh(uid)),
    known(getReportsStatsFresh(uid)),
  ])
  const statsById = {}
  const unknown = []
  ids.forEach((id, index) => {
    if (exercises[index].status === 'fulfilled') statsById[id] = exercises[index].value
    else unknown.push(id)
  })
  return {
    statsById,
    unknown,
    trainingStats: training.value ?? null,
    trainingUnknown: Boolean(training.unknown),
    reportsStats: reports.value ?? null,
    reportsUnknown: Boolean(reports.unknown),
  }
}

function unavailable(message) {
  const error = new Error(message)
  error.code = 'unavailable'
  return error
}

function requireKnown({ unknown, trainingUnknown, reportsUnknown }) {
  if (unknown.length || trainingUnknown || reportsUnknown) throw unavailable('Resumos fora do aparelho')
}

const REPAIR_WAIT_MS = 8000

// Editar ou excluir uma sessão com resumo pendente: primeiro aplica o pendente (precisa de rede),
// senão o recálculo tiraria do resumo algo que nunca entrou nele.
async function settlePending(uid, sessionId) {
  if (!readPending(uid).some((entry) => entry.sessionId === sessionId)) return
  if (globalThis.navigator?.onLine === false) throw unavailable('Resumo pendente sem rede')
  let timer
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve([]), REPAIR_WAIT_MS)
  })
  const { repaired } = await Promise.race([repairPendingStats(uid), timeout.then(() => ({ repaired: [] }))])
  clearTimeout(timer)
  if (!repaired.includes(sessionId)) throw unavailable('Resumo pendente')
}

// `programDays`: quantos dias tem o programa da sessão (o ativo), para os ciclos e o painel do personal.
export async function finishWorkout(uid, session, { durationSec, note, programDays, now = Date.now() }) {
  const today = localDateKey(now)
  const ids = [...exercisesById(session).keys()]
  const { statsById, unknown, trainingStats, trainingUnknown, reportsStats, reportsUnknown } = await readStatsForWrite(uid, ids)
  const bestById = Object.fromEntries(ids.map((id) => [id, statsById[id]?.best ?? null]))
  const finished = {
    ...finishSession(session, { now, durationSec, note, bestById, previous: trainingUnknown ? null : previousForDay(trainingStats, session) }),
    id: session.id,
  }
  const exerciseStats = {}
  for (const [id, group] of exercisesById(finished)) {
    if (unknown.includes(id)) continue
    const next = applyToExerciseStats(statsById[id], { sessionId: finished.id, date: finished.date, name: group.name, sets: group.sets, tracking: group.tracking })
    if (next !== statsById[id]) exerciseStats[id] = next
  }
  const nextTraining = trainingUnknown ? null : applyToTrainingStats(trainingStats, finished, today, { programDays })
  const nextReports = reportsUnknown ? null : applyToReports(reportsStats, finished)
  const commit = commitFinishedSession(uid, finished, { exerciseStats, trainingStats: nextTraining, reportsStats: nextReports }, { releaseLock: true })
  // Presença do dia nas turmas (frente TURMA). Nunca segura nem derruba o treino.
  Promise.resolve().then(() => recordPresence(uid, finished)).catch(() => {})
  const pendingIds = unknown.filter((id) => hasDone(exercisesById(finished).get(id)?.sets ?? []))
  addPending(uid, { sessionId: finished.id, exerciseIds: pendingIds, training: trainingUnknown, reports: reportsUnknown })
  return {
    session: finished,
    exerciseStats,
    trainingStats: nextTraining,
    reportsStats: nextReports,
    commit,
    pending: pendingIds.length > 0 || trainingUnknown || reportsUnknown,
  }
}

// Editar uma sessão concluída: tira a versão antiga dos resumos e põe a nova. Selos contra o que havia antes dela.
export async function saveEditedWorkout(uid, before, after, { durationSec, note, now = Date.now() }) {
  await settlePending(uid, before.id)
  const today = localDateKey(now)
  const old = exercisesById(before)
  const ids = [...new Set([...old.keys(), ...exercisesById(after).keys()])]
  const read = await readStatsForWrite(uid, ids)
  requireKnown(read)
  const { statsById, trainingStats, reportsStats } = read
  const bestById = Object.fromEntries(ids.map((id) => [id, bestBefore(statsById[id], before.id, before.date)]))
  const edited = {
    ...finishSession(after, { now: before.finishedAt ?? now, durationSec, note, bestById, previous: before.previous ?? null }),
    id: before.id,
  }
  const groups = exercisesById(edited)
  const exerciseStats = {}
  for (const id of ids) {
    const prev = statsById[id]
    const removed = old.has(id) && hasDone(old.get(id).sets) ? removeFromExerciseStats(prev, before.id, before.date) : prev
    const group = groups.get(id)
    const value = group ? applyToExerciseStats(removed, { sessionId: edited.id, date: edited.date, name: group.name, sets: group.sets, tracking: group.tracking }) : removed
    if (value !== prev) exerciseStats[id] = value
  }
  const nextTraining = applyEditToTrainingStats(trainingStats, before, edited, today)
  // Sem relatórios ainda (antes do recálculo): continua sem; o recálculo conta a sessão já editada.
  const nextReports = reportsStats ? editReports(reportsStats, before, edited) : null
  const commit = commitFinishedSession(uid, edited, { exerciseStats, trainingStats: nextTraining, reportsStats: nextReports })
  return { session: edited, exerciseStats, trainingStats: nextTraining, reportsStats: nextReports, commit }
}

// Excluir: recalcula exerciseStats (pelo histórico guardado) e stats (pelas últimas 60 sessões, do servidor).
export async function deleteWorkout(uid, session, { now = Date.now() } = {}) {
  await settlePending(uid, session.id)
  const today = localDateKey(now)
  const groups = exercisesById(session)
  const ids = [...groups.keys()]
  const [read, context] = await Promise.all([readStatsForWrite(uid, ids), getRecalcContext(uid, session)])
  requireKnown(read)
  const { statsById, trainingStats, reportsStats } = read
  const exerciseStats = {}
  for (const id of ids) {
    if (!statsById[id] || !hasDone(groups.get(id).sets)) continue
    const next = removeFromExerciseStats(statsById[id], session.id, session.date)
    if (next !== statsById[id]) exerciseStats[id] = next
  }
  const nextTraining = trainingStats ? removeFromTrainingStats(trainingStats, session, { ...context, today }) : null
  const nextReports = removeFromReports(reportsStats, session)
  const commit = commitDeletedSession(uid, session.id, { exerciseStats, trainingStats: nextTraining, reportsStats: nextReports })
  removePending(uid, [session.id])
  return { exerciseStats, trainingStats: nextTraining, reportsStats: nextReports, commit }
}

// Com rede de novo: aplica nos resumos o que ficou de fora e recalcula os recordes desses exercícios
// (sem o resumo não dava para saber a marca de antes). Espera a fila do aparelho subir antes.
// Devolve os ids das sessões consertadas (as que não deram ficam para a próxima vez).
export async function repairPendingStats(uid, { db: targetDb = db } = {}) {
  const pending = readPending(uid)
  await waitForPendingWrites(targetDb)
  const repaired = []
  for (const entry of pending) {
    try {
      const session = await getFromServer(uid, 'session', entry.sessionId)
      if (!session || session.status === 'discarded') {
        removePending(uid, [entry.sessionId])
        repaired.push(entry.sessionId)
        continue
      }
      if (session.status !== 'done') continue
      const ids = entry.exerciseIds.filter((id) => exercisesById(session).has(id))
      const before = {}
      for (const id of ids) before[id] = await getFromServer(uid, 'exerciseStats', id)
      const rescored = ids.length ? withRecords(session, Object.fromEntries(ids.map((id) => [id, before[id]?.best ?? null])), ids) : session
      const groups = exercisesById(rescored)
      const exerciseStats = {}
      for (const id of ids) {
        const group = groups.get(id)
        const next = applyToExerciseStats(before[id], { sessionId: session.id, date: session.date, name: group.name, sets: group.sets, tracking: group.tracking })
        if (next !== before[id]) exerciseStats[id] = next
      }
      const serverStats = await getFromServer(uid, 'stats')
      let trainingStats = null
      if (entry.training) trainingStats = applyToTrainingStats(serverStats, rescored, localDateKey())
      else if (serverStats?.recent?.some((item) => item.id === session.id && item.prs !== rescored.prs.length)) {
        trainingStats = { ...serverStats, recent: serverStats.recent.map((item) => (item.id === session.id ? { ...item, prs: rescored.prs.length } : item)) }
      }
      const changed = JSON.stringify(rescored.prs) !== JSON.stringify(session.prs ?? [])
      // Relatórios: a sessão entra (se ficou de fora) ou troca os recordes refeitos (aplicar é idempotente).
      let reportsStats = null
      if (entry.reports || changed) {
        const serverReports = await getFromServer(uid, 'reports')
        if (entry.reports) reportsStats = applyToReports(serverReports, rescored)
        else if (serverReports) reportsStats = editReports(serverReports, session, rescored)
      }
      const commit = commitRepair(uid, { session: changed ? rescored : null, exerciseStats, trainingStats, reportsStats })
      // Já está na fila do aparelho (sobe sozinha): sai da lista agora, para nunca aplicar duas vezes.
      removePending(uid, [entry.sessionId])
      repaired.push(entry.sessionId)
      commit.catch(() => addPending(uid, entry))
    } catch {
      // segue pendente
    }
  }
  const statsChanged = await reconcileServerStats(targetDb, uid)
  return { repaired, statsChanged }
}
