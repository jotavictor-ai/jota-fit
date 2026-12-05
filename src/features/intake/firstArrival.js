import { STORAGE_PREFIX } from '@/lib/session'

// Só a criação confirmada do perfil inicia o fluxo. Abrir ou editar uma ficha antiga não basta.
export function nextArrival(current, event) {
  if (!current && event === 'new-profile') return 'started'
  if (current === 'started' && event === 'completed') return 'ready'
  if (current === 'ready' && event === 'visited') return null
  return current
}

export function readArrival(uid, storage) {
  try {
    return (storage ?? globalThis.localStorage).getItem(`${STORAGE_PREFIX}primeira-chegada:${uid}`) ?? null
  } catch {
    return null
  }
}

export function updateArrival(uid, event, storage) {
  try {
    const device = storage ?? globalThis.localStorage
    const current = readArrival(uid, device)
    const next = nextArrival(current, event)
    if (next === current) return
    const key = `${STORAGE_PREFIX}primeira-chegada:${uid}`
    if (next) device.setItem(key, next)
    else device.removeItem(key)
  } catch {
    // Com armazenamento bloqueado, a ficha segue normalmente.
  }
}
