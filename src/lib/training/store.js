import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { toMillis } from '@/lib/invite-model'
import { confirmQueryEmpty, serverOrCache as raceServer, readCacheFirst, unavailableError as unavailable } from '@/lib/reads'
import { sanitizeExercises } from './session'
import { knownEmptyState, readActiveState } from './active-state'

// Treino registrado no Firestore: users/{uid}/sessions, exerciseStats, stats/training e stats/reports.
// Mostrar: o que o aparelho já tem, na hora (a academia nem sempre tem sinal); em paralelo, o servidor
// confere e a tela se atualiza se mudou. Consulta: servidor, com o cache como reserva em 2,5 s.
// Gravar (concluir, editar, excluir): servidor primeiro (outro aparelho pode ter gravado), cache sem rede.
// Documento que nem o servidor nem o cache conhecem é erro 'unavailable', nunca "não existe".
// Gravação: offline-first (o cache local já mostra; a fila sobe quando a internet voltar).

const sessionsOf = (uid) => collection(db, 'users', uid, 'sessions')
const sessionRef = (uid, id) => doc(db, 'users', uid, 'sessions', id)
const activeLockRef = (uid) => doc(db, 'users', uid, 'sessionLocks', 'active')
const statsRef = (uid) => doc(db, 'users', uid, 'stats', 'training')
const reportsRef = (uid) => doc(db, 'users', uid, 'stats', 'reports')
const exerciseStatsRef = (uid, exerciseId) => doc(db, 'users', uid, 'exerciseStats', exerciseId)

export function newSessionId(uid) {
  return doc(sessionsOf(uid)).id
}

// ---------- conversão ----------

// Em memória os horários são ms; createdAt/updatedAt ficam só no servidor.
export function fromSessionSnap(snap) {
  const data = { ...snap.data() }
  delete data.createdAt
  delete data.updatedAt
  return { ...data, id: snap.id, startedAt: toMillis(data.startedAt) ?? Date.now(), finishedAt: toMillis(data.finishedAt) }
}

function sessionContent(session) {
  return {
    exercises: sanitizeExercises(session.exercises),
    totals: session.totals,
    prs: session.prs ?? [],
  }
}

function sessionDoc(session) {
  return {
    programId: session.programId,
    programName: session.programName,
    dayId: session.dayId,
    dayName: session.dayName,
    status: session.status,
    startedAt: Timestamp.fromMillis(session.startedAt),
    date: session.date,
    retro: Boolean(session.retro),
    ...sessionContent(session),
    muscles: session.muscles ?? [],
    activeLock: true,
  }
}

// O que muda ao concluir ou editar uma sessão concluída (createdAt, programa, dia e data ficam).
function finishedFields(session) {
  return {
    ...sessionContent(session),
    status: session.status,
    finishedAt: Timestamp.fromMillis(session.finishedAt),
    durationSec: session.durationSec ?? null,
    note: session.note || null,
    previous: session.previous ?? null,
    muscles: session.muscles ?? [],
    updatedAt: serverTimestamp(),
  }
}

// ---------- leitura ----------
// raceServer: servidor com prazo de 2,5 s, cache como reserva, 'unavailable' sem os dois (src/lib/reads.js).

// Documento: cache na hora (+ servidor em segundo plano via `onServer`); sem cache, o servidor.
const readDoc = (ref, onServer) => readCacheFirst(ref, onServer)

const statsData = (snap) => (snap.exists() ? snap.data() : null)

export async function getTrainingStats(uid, onServer) {
  const snap = await readDoc(statsRef(uid), onServer && ((fresh) => onServer(statsData(fresh))))
  return statsData(snap)
}

// Relatórios (stats/reports): semana, mês e tudo; o calendário e os recordes. Só os relatórios leem.
export async function getReportsStats(uid, onServer) {
  const snap = await readDoc(reportsRef(uid), onServer && ((fresh) => onServer(statsData(fresh))))
  return statsData(snap)
}

export async function getExerciseStats(uid, exerciseId, onServer) {
  const snap = await readDoc(exerciseStatsRef(uid, exerciseId), onServer && ((fresh) => onServer(statsData(fresh))))
  return statsData(snap)
}

// Vários exercícios em paralelo (1 leitura cada). Só entram os conhecidos (resumo ou null = nunca fez);
// sem rede e sem cópia, o id fica de fora (não vira "nunca fez").
export async function getExerciseStatsMany(uid, exerciseIds) {
  const ids = [...new Set(exerciseIds)]
  const results = await Promise.allSettled(ids.map((id) => getExerciseStats(uid, id)))
  return Object.fromEntries(ids.flatMap((id, index) => (results[index].status === 'fulfilled' ? [[id, results[index].value]] : [])))
}

// Para gravar: servidor primeiro, cache sem rede, erro se nenhum dos dois conhece.
function readDocFresh(ref) {
  return raceServer(
    () => getDoc(ref),
    () => getDocFromCache(ref),
  )
}

export async function getTrainingStatsFresh(uid) {
  return statsData(await readDocFresh(statsRef(uid)))
}

export async function getReportsStatsFresh(uid) {
  return statsData(await readDocFresh(reportsRef(uid)))
}

// Editar um treino sem rede precisa de stats/reports no aparelho: com rede, busca uma vez se ainda não tem
// (já em cache, 0 leitura). O "não existe" também fica guardado.
export async function warmReportsCache(uid) {
  try {
    await getDocFromCache(reportsRef(uid))
  } catch {
    await getDoc(reportsRef(uid)).catch(() => {})
  }
}

export async function getExerciseStatsFresh(uid, exerciseId) {
  return statsData(await readDocFresh(exerciseStatsRef(uid, exerciseId)))
}

// Conserto dos resumos pendentes: só o servidor vale.
export async function getFromServer(uid, kind, id) {
  const refs = { session: () => sessionRef(uid, id), stats: () => statsRef(uid), reports: () => reportsRef(uid) }
  const ref = refs[kind]?.() ?? exerciseStatsRef(uid, id)
  const snap = await getDocFromServer(ref)
  if (kind === 'session') return snap.exists() ? fromSessionSnap(snap) : null
  return statsData(snap)
}

export async function getSession(uid, id, onServer) {
  const snap = await readDoc(sessionRef(uid, id), onServer && ((fresh) => onServer(fresh.exists() ? fromSessionSnap(fresh) : null)))
  return snap.exists() ? fromSessionSnap(snap) : null
}

// Sessão em andamento (no máximo uma): `where status == active limit 1`, índice simples.
export async function getActiveSession(uid, onServer) {
  const active = query(sessionsOf(uid), where('status', '==', 'active'), limit(1))
  const pick = (snap) => (snap.empty ? null : fromSessionSnap(snap.docs[0]))
  const knownEmpty = knownEmptyState(uid)
  return readActiveState({
    fromCache: async () => pick(await getDocsFromCache(active)),
    fromServer: async () => pick(await getDocsFromServer(active)),
    readKnownEmpty: knownEmpty.read,
    writeKnownEmpty: knownEmpty.write,
    onServer,
  })
}

const byNewest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.finishedAt ?? 0) - (a.finishedAt ?? 0))

// Histórico: `orderBy date desc`, índice simples. Página = { sessions (só as concluídas), cursor }.
export async function getHistoryPage(uid, { cursor = null, size = 30 } = {}) {
  const parts = [sessionsOf(uid), orderBy('date', 'desc')]
  if (cursor) parts.push(startAfter(cursor))
  parts.push(limit(size))
  const page = query(...parts)
  const snap = await raceServer(
    () => getDocs(page),
    () => getDocsFromCache(page),
  )
  const sessions = snap.docs
    .map(fromSessionSnap)
    .filter((session) => session.status === 'done')
    .sort(byNewest)
  const next = snap.docs.length === size ? snap.docs.at(-1) : null
  const previous = cursor ? null : knownEmptyState(uid, { scope: 'history' })
  confirmQueryEmpty(!next && !sessions.length, snap.metadata.fromCache, previous)
  return { sessions, cursor: next }
}

// Para excluir: as últimas sessões concluídas que sobram e se sobra outra no mesmo dia.
// Só do servidor: recalcular com um cache incompleto apagaria dado bom.
export async function getRecalcContext(uid, removed) {
  const recent = query(sessionsOf(uid), orderBy('date', 'desc'), limit(60))
  const sameDate = query(sessionsOf(uid), where('date', '==', removed.date))
  const fromServer = (target) =>
    raceServer(
      () => getDocsFromServer(target),
      () => Promise.reject(unavailable()),
      8000,
    )
  const [recentSnap, sameSnap] = await Promise.all([fromServer(recent), fromServer(sameDate)])
  const done = (snap) => snap.docs.map(fromSessionSnap).filter((session) => session.status === 'done' && session.id !== removed.id)
  return { remaining: done(recentSnap).sort(byNewest), sameDayLeft: done(sameSnap).length > 0 }
}

// ---------- gravação ----------

export function createSessionDoc(uid, id, session) {
  if (session.status === 'active') knownEmptyState(uid).write(false)
  const batch = writeBatch(db)
  batch.set(sessionRef(uid, id), { ...sessionDoc(session), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  batch.set(activeLockRef(uid), { sessionId: id })
  return batch.commit()
}

// Progresso da sessão em andamento (cada série marcada).
export function saveSessionProgress(uid, id, session) {
  return updateDoc(sessionRef(uid, id), { ...sessionContent(session), updatedAt: serverTimestamp() })
}

export function discardSession(uid, session) {
  const batch = writeBatch(db)
  batch.update(sessionRef(uid, session.id), { status: 'discarded', updatedAt: serverTimestamp() })
  if (session.activeLock) batch.delete(activeLockRef(uid))
  return batch.commit()
}

function writeStats(batch, uid, { exerciseStats, trainingStats, reportsStats }) {
  for (const [exerciseId, stats] of Object.entries(exerciseStats)) {
    if (stats) batch.set(exerciseStatsRef(uid, exerciseId), { ...stats, updatedAt: serverTimestamp() })
    else batch.delete(exerciseStatsRef(uid, exerciseId))
  }
  if (trainingStats) batch.set(statsRef(uid), { ...trainingStats, updatedAt: serverTimestamp() })
  if (reportsStats) batch.set(reportsRef(uid), { ...reportsStats, updatedAt: serverTimestamp() })
}

// Conserto de pendentes: os resumos e, se os recordes mudaram, as séries e os recordes da sessão.
export function commitRepair(uid, { session, exerciseStats, trainingStats, reportsStats }) {
  const batch = writeBatch(db)
  if (session) batch.update(sessionRef(uid, session.id), { ...sessionContent(session), updatedAt: serverTimestamp() })
  writeStats(batch, uid, { exerciseStats, trainingStats, reportsStats })
  return batch.commit()
}

// Concluir (ou salvar a edição de uma concluída): sessão, exerciseStats, stats/training e stats/reports
// num batch só.
export function commitFinishedSession(uid, session, stats, { releaseLock = false } = {}) {
  const batch = writeBatch(db)
  batch.update(sessionRef(uid, session.id), finishedFields(session))
  if (releaseLock && session.activeLock) batch.delete(activeLockRef(uid))
  writeStats(batch, uid, stats)
  return batch.commit()
}

export function commitDeletedSession(uid, sessionId, stats) {
  const batch = writeBatch(db)
  batch.delete(sessionRef(uid, sessionId))
  writeStats(batch, uid, stats)
  return batch.commit()
}
