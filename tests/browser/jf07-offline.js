import { signInAnonymously } from 'firebase/auth'
import { collection, disableNetwork, doc, enableNetwork, getDocFromCache, getDocFromServer, getDocsFromCache, waitForPendingWrites } from 'firebase/firestore'
import { auth, db } from './jf07-firebase'
import { createSessionDoc } from '../../src/lib/training/store'
import { readSessionV2 } from '../../src/lib/jf07-firestore'

globalThis.__result = { done: false }
const params = new URLSearchParams(globalThis.location.search)
const id = 'offline-420'
const pause = () => new Promise((resolve) => setTimeout(resolve, 50))

async function cached(uid) {
  const root = doc(db, 'users', uid, 'sessions', id)
  const parent = await getDocFromCache(root)
  let exercises = 0
  let sets = 0
  for (let index = 0; index < 20; index++) {
    const exercise = doc(root, 'exercises', String(index).padStart(2, '0'))
    if ((await getDocFromCache(exercise)).exists()) exercises++
    sets += (await getDocsFromCache(collection(exercise, 'sets'))).size
  }
  return { parent: parent.exists(), exercises, sets }
}

async function run() {
  await auth.authStateReady()
  if (params.get('phase') === 'queue') {
    const { user } = await signInAnonymously(auth)
    localStorage.setItem('jf07-offline-uid', user.uid)
    await disableNetwork(db)
    const ex = { name: 'Supino', group: 'Peito', primary: ['chest'], secondary: [], view: 'anterior', focus: 'upper', equipment: 'Barra', tracking: 'reps' }
    const exercises = Array.from({ length: 20 }, (_, index) => ({
      itemId: `item-${index}`, exerciseId: 'barbell-bench-press', ex,
      target: { sets: 20, restSec: 0 },
      sets: Array.from({ length: 20 }, () => ({ type: 'work', done: false })),
    }))
    const session = {
      programId: 'p1', programName: 'Programa', dayId: 'd1', dayName: 'Treino', status: 'active',
      startedAt: Date.now(), date: '2026-10-15', retro: false, exercises,
      totals: { volumeKg: 0, sets: 0, reps: 0, durationSec: 0 }, prs: [], muscles: [],
    }
    void createSessionDoc(user.uid, id, session)
    let state
    const deadline = Date.now() + 15000
    do {
      state = await cached(user.uid)
      if (state.parent && state.exercises === 20 && state.sets === 400) break
      await pause()
    } while (Date.now() < deadline)
    globalThis.__result = { done: true, stage: 'queued', ...state }
    return
  }
  await disableNetwork(db)
  const uid = localStorage.getItem('jf07-offline-uid')
  if (!uid || auth.currentUser?.uid !== uid) throw new Error('Sessão de autenticação não persistiu após fechar o app.')
  const before = await cached(uid)
  await enableNetwork(db)
  await waitForPendingWrites(db)
  const root = doc(db, 'users', uid, 'sessions', id)
  const parent = await getDocFromServer(root)
  const lock = await getDocFromServer(doc(db, 'users', uid, 'sessionLocks', 'active'))
  const full = parent.exists() ? await readSessionV2(root.path, parent.data(), { serverOnly: true }) : null
  globalThis.__result = {
    done: true, stage: 'reopened', before,
    serverConsistent: Boolean(full && full.exercises.length === 20 && full.exercises.every((exercise) => exercise.sets.length === 20)
      && lock.data()?.sessionId === id && parent.data().status === 'active'),
  }
}

run().catch((error) => { globalThis.__result = { done: true, error: error.stack || error.message } })
