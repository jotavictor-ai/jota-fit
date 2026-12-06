import { collection, doc, getDocFromServer, getDocsFromServer, runTransaction, serverTimestamp } from 'firebase/firestore'
import { rebuildStats, sameDoc } from '../reports/rebuild.js'
import { localDateKey } from './dates.js'
import { readProgramV2, readSessionV2 } from '@/lib/jf07-firestore'

// O servidor é a fonte para os dois resumos de treino. A transação só grava se os resumos lidos
// durante a varredura ainda forem os atuais; uma conclusão concorrente pede nova tentativa depois.
export async function reconcileServerStats(db, uid) {
  const trainingRef = doc(db, 'users', uid, 'stats', 'training')
  const reportsRef = doc(db, 'users', uid, 'stats', 'reports')
  const [sessionsSnap, programsSnap, trainingSnap, reportsSnap] = await Promise.all([
    getDocsFromServer(collection(db, 'users', uid, 'sessions')),
    getDocsFromServer(collection(db, 'users', uid, 'programs')),
    getDocFromServer(trainingRef),
    getDocFromServer(reportsRef),
  ])
  const sessions = await Promise.all(sessionsSnap.docs.map(async (snap) => {
    const source = snap.data()
    const data = source.schemaVersion === 2 ? await readSessionV2(snap.ref.path, source, { serverOnly: true }) : source
    return { ...data, id: snap.id, startedAt: data.startedAt?.toMillis?.() ?? 0 }
  }))
  const programs = await Promise.all(programsSnap.docs.map(async (snap) => {
    const source = snap.data()
    const data = source.schemaVersion === 2 ? await readProgramV2(snap.ref.path, source, { serverOnly: true }) : source
    return { ...data, id: snap.id }
  }))
  const next = rebuildStats({ sessions, programs, today: localDateKey() })
  const before = [trainingSnap.data() ?? null, reportsSnap.data() ?? null]
  const desired = [next.training, next.reports]
  const refs = [trainingRef, reportsRef]
  const changed = desired.map((data, index) => (next.sessions > 0 || before[index]) && !sameDoc(before[index], data))
  if (!changed.some(Boolean)) return false

  await runTransaction(db, async (transaction) => {
    const current = await Promise.all(refs.map((ref) => transaction.get(ref)))
    if (current.some((snap, index) => !sameDoc(snap.data() ?? null, before[index]))) {
      throw new Error('Resumos alterados durante a reconciliação')
    }
    changed.forEach((write, index) => {
      if (write) transaction.set(refs[index], { ...desired[index], updatedAt: serverTimestamp() })
    })
  })
  return true
}
