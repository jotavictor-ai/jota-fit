import { useEffect, useState } from 'react'
import { STORAGE_PREFIX } from '@/lib/session'

// Relógio que só bate com a tela visível (cronômetro da sessão e descanso).
export function useNow(intervalMs = 1000, active = true) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return undefined
    let id = null
    const tick = () => setNow(Date.now())
    const start = () => {
      tick()
      id = setInterval(tick, intervalMs)
    }
    const onVisibility = () => {
      clearInterval(id)
      if (document.visibilityState === 'visible') start()
    }
    start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [intervalMs, active])
  return now
}

// Tela acesa durante a sessão, quando o aparelho deixa (Wake Lock). Volta a pedir ao voltar para o app.
export function useWakeLock(active) {
  useEffect(() => {
    const api = globalThis.navigator?.wakeLock
    if (!active || !api) return undefined
    let sentinel = null
    let cancelled = false
    async function request() {
      if (document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return
      try {
        sentinel = await api.request('screen')
        if (cancelled) sentinel.release().catch(() => {})
      } catch {
        sentinel = null
      }
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', request)
      sentinel?.release().catch(() => {})
    }
  }, [active])
}

// Onde a pessoa estava na sessão (exercício, série, descanso), por aparelho. Sair do app apaga (prefixo).
const key = (sessionId) => `${STORAGE_PREFIX}sessao:${sessionId}`

export function readLocalState(sessionId) {
  try {
    const raw = globalThis.localStorage?.getItem(key(sessionId))
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function writeLocalState(sessionId, value) {
  try {
    if (value) globalThis.localStorage?.setItem(key(sessionId), JSON.stringify(value))
    else globalThis.localStorage?.removeItem(key(sessionId))
  } catch {
    // armazenamento cheio ou bloqueado: a sessão segue, só não lembra o descanso
  }
}
