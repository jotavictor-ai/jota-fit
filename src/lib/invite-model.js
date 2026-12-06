// Regras puras do convite (sem Firebase), testadas em invite-model.test.js.

// 24 bytes = 192 bits, viram 32 caracteres base64url (o formato que firestore.rules aceita).
export const TOKEN_BYTES = 24
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/
export const INVITE_DAYS = 7
export const NOTE_MAX = 80

const DAY_MS = 24 * 60 * 60 * 1000
// As regras recusam validade acima de 7 dias contados pelo servidor: a folga cobre relógio adiantado.
const CLOCK_MARGIN_MS = 60 * 60 * 1000

function base64url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function generateToken(cryptoImpl = globalThis.crypto) {
  const bytes = new Uint8Array(TOKEN_BYTES)
  cryptoImpl.getRandomValues(bytes)
  return base64url(bytes)
}

export function isValidToken(value) {
  return typeof value === 'string' && TOKEN_PATTERN.test(value)
}

export function inviteLink(origin, token) {
  return `${origin.replace(/\/+$/, '')}/convite/${token}`
}

export function inviteExpiry(nowMs) {
  return nowMs + INVITE_DAYS * DAY_MS - CLOCK_MARGIN_MS
}

export function linkId(personalUid, alunoId) {
  return `${personalUid}_${alunoId}`
}

export function cleanNote(value) {
  return (value ?? '').replace(/\s+/g, ' ').trim()
}

export function validateNote(value) {
  if (cleanNote(value).length > NOTE_MAX) return `Nota muito longa. Use até ${NOTE_MAX} caracteres.`
  return null
}

// Timestamp do Firestore, Date ou número. Escrita pendente (serverTimestamp ainda sem valor) vira null.
export function toMillis(value) {
  if (value == null) return null
  if (typeof value === 'number') return value
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (value instanceof Date) return value.getTime()
  return null
}

export function isExpired(invite, nowMs) {
  const expires = toMillis(invite?.expiresAt)
  return expires != null && expires <= nowMs
}

// O que a tela do convite mostra para quem abriu o link.
// missing | own | linked | revoked | used | expired | open
export function inviteState(invite, { uid, link = null, now }) {
  if (!invite) return 'missing'
  if (invite.personalUid === uid) return 'own'
  if (link) return 'linked'
  if (invite.status === 'revoked') return 'revoked'
  if (invite.status === 'used') return 'used'
  if (invite.status !== 'open' || isExpired(invite, now)) return 'expired'
  return 'open'
}

// Destino depois do login: só caminho interno do app (nada de //outro-site ou loop no /entrar).
export function safeNext(value) {
  if (typeof value !== 'string') return null
  for (const char of value) {
    const code = char.charCodeAt(0)
    if (code < 32 || code === 127) return null
  }
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
  if (value === '/entrar' || value.startsWith('/entrar/') || value.startsWith('/entrar?')) return null
  return value
}
