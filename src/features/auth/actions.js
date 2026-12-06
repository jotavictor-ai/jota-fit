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
import { canFallBackToRedirect, clearGoogleRedirect, consumeGoogleRedirect, markGoogleRedirect } from '@/lib/auth-flow'
import { auth, db } from '@/lib/firebase'
import { safeNext } from '@/lib/invite-model'
import { retryLogoutCleanup, signOutAndClear } from '@/lib/session'

const EMAIL_KEY = 'jotafit:emailForSignIn'

function googleProvider() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  return provider
}

// `method` vem de googleSignInMethod (celular e app instalado: redirect; computador: popup). O popup precisa
// abrir no mesmo toque: nada de await antes dele. Popup barrado segue por redirect (`onRedirect` avisa a tela).
// O redirect volta para a URL atual, com ?next= e tudo; ele não resolve (a página sai para o Google).
export async function signInWithGoogle(method, { onRedirect } = {}) {
  if (method === 'popup') {
    try {
      return await signInWithPopup(auth, googleProvider())
    } catch (error) {
      if (!canFallBackToRedirect(error)) throw error
      onRedirect?.()
    }
  }
  markGoogleRedirect(globalThis.sessionStorage, Date.now())
  try {
    return await signInWithRedirect(auth, googleProvider())
  } catch (error) {
    clearGoogleRedirect(globalThis.sessionStorage)
    throw error
  }
}

// Esta carga da página é a volta do Google? Lido (e apagado) uma vez, ao abrir o app: vale para a tela de
// entrada e para o convite, que mostram "Entrando..." enquanto o SDK termina o login.
export const returnedFromGoogle = consumeGoogleRedirect(globalThis.sessionStorage, Date.now())

// Volta do redirect: o SDK entrega o resultado (ou o erro) uma vez só e depois devolve null. Guardar a promessa
// deixa a tela montar de novo (StrictMode, convite → login) sem perder o erro.
let redirectOutcome = null
export function googleRedirectOutcome() {
  redirectOutcome ??= getRedirectResult(auth)
  return redirectOutcome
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

// Sair tenta limpar os dados locais e recarrega em /entrar com aviso se o IndexedDB resistir.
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

export function retryCacheClear() {
  return retryLogoutCleanup({
    terminate: () => terminate(db),
    clearPersistence: () => clearIndexedDbPersistence(db),
    goTo: (path) => window.location.replace(path),
  })
}
