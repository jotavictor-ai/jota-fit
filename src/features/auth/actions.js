import {
  GoogleAuthProvider,
  getRedirectResult,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
} from 'firebase/auth'
import { clearIndexedDbPersistence, terminate } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { safeNext } from '@/lib/invite-model'
import { signOutAndClear } from '@/lib/session'

const EMAIL_KEY = 'jotafit:emailForSignIn'

function googleProvider() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  return provider
}

// Popup em todos os aparelhos: o login roda em jota-fitnessapp.firebaseapp.com
// (único retorno autorizado no cliente OAuth) e popup funciona entre domínios.
// Redirect só se o navegador bloquear o popup.
export async function signInWithGoogle() {
  try {
    await signInWithPopup(auth, googleProvider())
  } catch (error) {
    if (error?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider())
      return
    }
    throw error
  }
}

export function completeGoogleRedirect() {
  return getRedirectResult(auth)
}

// `next` vai no próprio link: quem abre o e-mail volta para onde estava (ex.: o convite).
export async function sendEmailLink(email, next) {
  const target = safeNext(next)
  const query = target ? `?next=${encodeURIComponent(target)}` : ''
  await sendSignInLinkToEmail(auth, email, {
    url: `${window.location.origin}/entrar/link${query}`,
    handleCodeInApp: true,
  })
  window.localStorage.setItem(EMAIL_KEY, email)
}

export function isEmailLink(href = window.location.href) {
  return isSignInWithEmailLink(auth, href)
}

export function storedEmail() {
  return window.localStorage.getItem(EMAIL_KEY)
}

export async function completeEmailLink(email, href = window.location.href) {
  const result = await signInWithEmailLink(auth, email, href)
  window.localStorage.removeItem(EMAIL_KEY)
  return result
}

// Sair limpa tudo do aparelho (pode ser compartilhado) e recarrega em /entrar.
export function signOut(queryClient) {
  return signOutAndClear({
    signOut: () => firebaseSignOut(auth),
    terminate: () => terminate(db),
    clearPersistence: () => clearIndexedDbPersistence(db),
    queryClient,
    storage: window.localStorage,
    goTo: (path) => window.location.replace(path),
  })
}
