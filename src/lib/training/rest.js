// Descanso por timestamp (sem Firebase), testado em rest.test.js.
// Guarda quando acaba, não quanto falta: sobrevive a tela bloqueada, troca de aba e recarregar a página.
// Pausado, guarda quanto faltava. ±15 s mexe no fim (e no total, para o anel não pular).

export const REST_STEP_SEC = 15

export function startRest(now, seconds, extra = {}) {
  const totalMs = Math.max(0, Math.round(seconds * 1000))
  return { ...extra, startedAt: now, endsAt: now + totalMs, totalMs, pausedLeftMs: null }
}

export function isRestPaused(rest) {
  return rest?.pausedLeftMs != null
}

export function restLeftMs(rest, now) {
  if (!rest) return 0
  if (isRestPaused(rest)) return rest.pausedLeftMs
  return Math.max(0, rest.endsAt - now)
}

export function isRestDone(rest, now) {
  return Boolean(rest) && !isRestPaused(rest) && now >= rest.endsAt
}

export function pauseRest(rest, now) {
  if (!rest || isRestPaused(rest)) return rest
  return { ...rest, pausedLeftMs: restLeftMs(rest, now) }
}

export function resumeRest(rest, now) {
  if (!rest || !isRestPaused(rest)) return rest
  return { ...rest, endsAt: now + rest.pausedLeftMs, pausedLeftMs: null }
}

export function adjustRest(rest, now, deltaSec) {
  if (!rest) return rest
  const left = Math.max(0, restLeftMs(rest, now) + deltaSec * 1000)
  const totalMs = Math.max(left, rest.totalMs + deltaSec * 1000)
  if (isRestPaused(rest)) return { ...rest, totalMs, pausedLeftMs: left }
  return { ...rest, totalMs, endsAt: now + left }
}

// 0 = começou agora, 1 = acabou (anel).
export function restProgress(rest, now) {
  if (!rest || rest.totalMs <= 0) return 1
  return Math.min(1, Math.max(0, 1 - restLeftMs(rest, now) / rest.totalMs))
}

// "1:30", "0:05" (arredonda para cima: 0,2 s restando ainda mostra 0:01).
export function formatRest(ms) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

// Volta do armazenamento do aparelho: descarta lixo e descanso que acabou faz tempo.
export function restoreRest(value, now, { staleMs = 60_000 } = {}) {
  if (!value || typeof value !== 'object') return null
  const { endsAt, totalMs, pausedLeftMs } = value
  if (typeof endsAt !== 'number' || typeof totalMs !== 'number') return null
  if (pausedLeftMs != null && typeof pausedLeftMs !== 'number') return null
  if (pausedLeftMs == null && now - endsAt > staleMs) return null
  return value
}
