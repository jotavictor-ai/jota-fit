import { useSyncExternalStore } from 'react'
import { shouldOfferInstall } from '@/lib/pwa-install'

// Preferência do aparelho, inclusive quando outra pessoa entra. Não guarda dados da conta.
const dismissalKey = 'jotafit.pwa.dispensadoEm'
const changed = 'jotafit:instalacao'
const standalone = '(display-mode: standalone)'
let nativePrompt = null
let installedHere = false
let hasAction = false
let dismissedAt = 0

function notify() {
  window.dispatchEvent(new Event(changed))
}

function subscribe(callback) {
  window.addEventListener(changed, callback)
  return () => window.removeEventListener(changed, callback)
}

function isInstalled() {
  return installedHere || window.matchMedia(standalone).matches || navigator.standalone === true
}

function method() {
  if (/iPad|iPhone|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios'
  return nativePrompt ? 'native' : null
}

function offer() {
  let last = dismissedAt
  try {
    last = Math.max(last, Number(window.localStorage.getItem(dismissalKey)) || 0)
  } catch {
    // Com armazenamento bloqueado, a dispensa ainda vale nesta aba.
  }
  const available = method()
  return shouldOfferInstall({ hasAction, installed: isInstalled(), method: available, dismissedAt: last, now: Date.now() }) ? available : null
}

// O navegador pode liberar o prompt antes do login ou da primeira ação.
export function trackInstallEvents() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    nativePrompt = event
    notify()
  })
  window.addEventListener('appinstalled', () => {
    installedHere = true
    nativePrompt = null
    notify()
  })
  window.matchMedia(standalone).addEventListener('change', notify)
  window.addEventListener('storage', (event) => {
    if (event.key === dismissalKey) notify()
  })
}

export function useAppInstalled() {
  return useSyncExternalStore(subscribe, isInstalled, () => false)
}

export function useInstallOffer() {
  return useSyncExternalStore(subscribe, offer, () => null)
}

export function useInstallMethod() {
  return useSyncExternalStore(subscribe, method, () => null)
}

export function recordInstallAction(writeResult) {
  hasAction = true
  notify()
  return writeResult
}

export function dismissInstallOffer() {
  hasAction = false
  dismissedAt = Date.now()
  try {
    window.localStorage.setItem(dismissalKey, String(dismissedAt))
  } catch {
    // A aba mantém a preferência em memória.
  }
  notify()
}

export async function requestNativeInstall() {
  const event = nativePrompt
  if (!event) return
  nativePrompt = null
  hasAction = false
  notify()
  try {
    await event.prompt()
    if ((await event.userChoice).outcome === 'dismissed') dismissInstallOffer()
  } catch {
    // O navegador pode retirar a oferta. Só um novo evento permite tentar outra vez.
  }
}
