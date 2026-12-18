// Presença automática nas turmas ao concluir treino (frente TURMA).
// Chamado por finishWorkout (src/lib/training/service.js) em segundo plano: nunca segura nem derruba o treino.
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { fortalezaToday, isRecentFortalezaDate, presenceId } from './model'

const SESSION_WAIT_DELAYS_MS = [0, 150, 350, 700, 1200]
const WRITE_RETRY_DELAYS_MS = [500, 1200]

const sleep = (ms) => (ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve())

async function defaultDeps() {
  return {
    now: () => Date.now(),
    wait: sleep,
    async isSessionDone(uid, sessionId) {
      const snap = await getDoc(doc(db, 'users', uid, 'sessions', sessionId))
      return snap.exists() && snap.data()?.status === 'done'
    },
    async listMembershipClubIds(uid) {
      const snap = await getDocs(
        query(collection(db, 'memberships'), where('uid', '==', uid), limit(50)),
      )
      return snap.docs.map((d) => d.data()?.clubId).filter(Boolean)
    },
    async presenceExists(clubId, date, uid) {
      const snap = await getDoc(doc(db, 'clubs', clubId, 'presence', presenceId(date, uid)))
      return snap.exists()
    },
    async readMember(clubId, uid) {
      const snap = await getDoc(doc(db, 'clubs', clubId, 'members', uid))
      return snap.exists() ? snap.data() : null
    },
    async findJoinedChallengeForDate(clubId, uid, date) {
      const snap = await getDocs(
        query(collection(db, 'clubs', clubId, 'challenges'), orderBy('startDate', 'desc'), limit(5)),
      )
      for (const chSnap of snap.docs) {
        const ch = chSnap.data()
        if (!ch?.startDate || !ch?.endDate) continue
        if (date < ch.startDate || date > ch.endDate) continue
        const entrySnap = await getDoc(
          doc(db, 'clubs', clubId, 'challenges', chSnap.id, 'entries', uid),
        )
        if (entrySnap.exists()) return chSnap.id
      }
      return null
    },
    async writePresence(clubId, date, uid, payload) {
      await setDoc(doc(db, 'clubs', clubId, 'presence', presenceId(date, uid)), {
        ...payload,
        recordedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    },
  }
}

async function waitForDoneSession(uid, sessionId, deps) {
  for (const delay of SESSION_WAIT_DELAYS_MS) {
    if (delay > 0) await deps.wait(delay)
    try {
      if (await deps.isSessionDone(uid, sessionId)) return true
    } catch {
      // Offline ou cache ainda pendente: segue tentando até o fim da janela curta.
    }
  }
  return false
}

async function writeWithRetry(clubId, date, uid, payload, deps) {
  let lastError = null
  for (let attempt = 0; attempt <= WRITE_RETRY_DELAYS_MS.length; attempt += 1) {
    if (attempt > 0) await deps.wait(WRITE_RETRY_DELAYS_MS[attempt - 1])
    try {
      await deps.writePresence(clubId, date, uid, payload)
      return true
    } catch (error) {
      lastError = error
      if (error?.code !== 'permission-denied') return false
    }
  }
  return lastError ? false : true
}

// Grava a presença do dia em todas as turmas da pessoa. Nunca lança erro nem rejeita.
export async function recordPresence(uid, session, customDeps) {
  try {
    if (!uid || !session || session.status !== 'done' || !session.id || !session.date) {
      return null
    }
    const deps = customDeps ?? (await defaultDeps())
    const today = fortalezaToday(deps.now())
    if (!isRecentFortalezaDate(session.date, today)) {
      return null
    }

    const clubIds = await deps.listMembershipClubIds(uid)
    if (!clubIds.length) return []

    // Aguarda o commit da sessão concluída (finishWorkout dispara recordPresence sem esperar commitFinishedSession).
    await waitForDoneSession(uid, session.id, deps)

    const results = await Promise.allSettled(
      clubIds.map(async (clubId) => {
        if (await deps.presenceExists(clubId, session.date, uid)) return null
        const member = await deps.readMember(clubId, uid)
        if (!member) return null

        let visible = Boolean(member.showInRanking)
        let visibleChallengeId = null
        if (!visible) {
          const challengeId = await deps.findJoinedChallengeForDate(clubId, uid, session.date)
          if (challengeId) {
            visible = true
            visibleChallengeId = challengeId
          }
        }

        const ok = await writeWithRetry(
          clubId,
          session.date,
          uid,
          {
            uid,
            date: session.date,
            sessionId: session.id,
            visible,
            visibleChallengeId,
          },
          deps,
        )
        return ok ? clubId : null
      }),
    )

    return results
      .filter((item) => item.status === 'fulfilled' && item.value)
      .map((item) => item.value)
  } catch {
    return null
  }
}
