import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'

const params = new URLSearchParams(globalThis.location.search)
const app = initializeApp({ apiKey: 'demo-key', projectId: 'demo-jotafit', appId: 'jf07-offline' })
export const auth = getAuth(app)
connectAuthEmulator(auth, `http://127.0.0.1:${params.get('authPort')}`, { disableWarnings: true })
export const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
connectFirestoreEmulator(db, '127.0.0.1', Number(params.get('firestorePort')))
