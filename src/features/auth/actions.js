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
import { auth } from '@/lib/firebase'
import { prefersRedirect } from '@/lib/utils'

const EMAIL_KEY = 'jotafit:emailForSignIn'

function googleProvider() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  return provider
}

// Popup no desktop, redirect no celular. Popup bloqueado cai pro redirect.
export async function signInWithGoogle() {
  if (prefersRedirect()) {
    await signInWithRedirect(auth, googleProvider())
    return
  }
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

export async function sendEmailLink(email) {
  await sendSignInLinkToEmail(auth, email, {
    url: `${window.location.origin}/entrar/link`,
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

export function signOut() {
  return firebaseSignOut(auth)
}
