import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'

const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID,
}

const useEmulators = env.DEV && env.VITE_USE_EMULATORS === '1'

const hasConfig = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId)

// Com emulador, um projeto demo basta. Sem config em produção, o app mostra um aviso
// (o SDK ainda é iniciado com valores neutros para não quebrar a importação).
export const isFirebaseConfigured = useEmulators || hasConfig

const app = initializeApp(
  hasConfig
    ? firebaseConfig
    : { apiKey: 'demo-key', projectId: 'demo-jotafit', authDomain: 'localhost', appId: 'demo' },
)

export const auth = getAuth(app)
auth.languageCode = 'pt-BR'

// Cache offline persistente: a academia nem sempre tem sinal.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}
