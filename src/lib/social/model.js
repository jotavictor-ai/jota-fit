// Regras puras da frente SOCIAL (sem Firebase), testadas em model.test.js.
import { MUSCLES } from '../catalog/muscles.js'
import { toMillis } from '../invite-model.js'
import { isDateKey } from '../training/dates.js'
import { formatRecordValue } from '../training/format.js'
import { sessionTotals } from '../training/metrics.js'
import { sessionHighlight } from '../training/session.js'

export const CAPTION_MAX = 280
export const FEED_PAGE_SIZE = 10
export const MAX_FOLLOWED_QUERY = 30
export const POST_ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/

const VALID_MUSCLES = new Set(MUSCLES)

function cleanPhotoURL(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, 2048) : null
}

export function cleanProfileName(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

// Normaliza nome para busca por prefixo sem acento nem diferença de caixa.
export function normalizeName(value) {
  return cleanProfileName(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .slice(0, 80)
}

export function cleanCaption(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function validateCaption(value) {
  const cleaned = cleanCaption(value)
  if (cleaned.length > CAPTION_MAX) {
    return `Legenda muito longa. Use até ${CAPTION_MAX} caracteres.`
  }
  return null
}

// Perfil social mínimo: fechado por padrão, só com nome e foto.
export function buildSocialProfileData({ name, photoURL = null, isPrivate = true }) {
  const cleanedName = cleanProfileName(name)
  if (!cleanedName) throw new Error('Nome obrigatório para entrar no feed.')
  const nameLower = normalizeName(cleanedName) || cleanedName.toLowerCase()
  return {
    name: cleanedName,
    nameLower,
    photoURL: cleanPhotoURL(photoURL),
    private: Boolean(isPrivate),
  }
}

export function followId(followerUid, targetUid) {
  return `${followerUid}_${targetUid}`
}

// ID determinístico por sessão para evitar publicar o mesmo treino duas vezes.
export function workoutPostId(sessionId) {
  const raw = String(sessionId ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 78)
  if (!raw) throw new Error('Sessão inválida para publicação.')
  return `w_${raw}`
}

function clampInt(value, min, max) {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

function clampNumber(value, min, max) {
  const n = Number(value)
  if (!Number.isFinite(n)) return min
  const clamped = Math.min(max, Math.max(min, n))
  return Math.round(clamped * 10) / 10
}

// Monta o card de treino para publicação a partir da sessão concluída.
// Lista fechada de campos: nunca copia peso corporal, comida, medidas ou foto.
export function buildWorkoutCard(session, author, caption = '') {
  if (!session || session.status !== 'done') {
    throw new Error('Só treinos concluídos podem ser publicados.')
  }
  if (!isDateKey(session.date)) {
    throw new Error('Data do treino inválida.')
  }
  const authorName = cleanProfileName(author?.name)
  if (!author?.uid || !authorName) {
    throw new Error('Perfil social obrigatório para publicar.')
  }
  const sessionId = String(session.id ?? '').trim().slice(0, 80)
  if (!sessionId) {
    throw new Error('Sessão sem identificador.')
  }

  const captionError = validateCaption(caption)
  if (captionError) throw new Error(captionError)

  const totals = session.totals ?? sessionTotals(session.exercises ?? [])
  const durationSec =
    session.durationSec != null && Number.isFinite(Number(session.durationSec))
      ? clampInt(session.durationSec, 0, 86400)
      : null
  const sets = clampInt(totals.sets ?? 0, 0, 500)
  const reps = clampInt(totals.reps ?? 0, 0, 10000)
  const volumeKg = clampNumber(totals.volumeKg ?? 0, 0, 500000)
  const prCount = clampInt(Array.isArray(session.prs) ? session.prs.length : 0, 0, 240)

  let prHighlight = null
  if (prCount > 0 && Array.isArray(session.exercises)) {
    const highlight = sessionHighlight(session)
    if (highlight?.type === 'record' && highlight.record) {
      const text = `${highlight.name} · ${formatRecordValue(highlight.record)}`.trim()
      if (text) prHighlight = text.slice(0, 120)
    }
  }

  const muscles = []
  for (const muscle of session.muscles ?? []) {
    if (VALID_MUSCLES.has(muscle) && !muscles.includes(muscle)) {
      muscles.push(muscle)
      if (muscles.length >= 18) break
    }
  }

  return {
    kind: 'workout',
    authorUid: author.uid,
    authorName,
    authorPhotoURL: cleanPhotoURL(author.photoURL),
    sessionId,
    workoutName: cleanProfileName(session.dayName) || 'Treino',
    date: session.date,
    durationSec,
    sets,
    reps,
    volumeKg,
    prCount,
    prHighlight,
    muscles,
    caption: cleanCaption(caption),
    hidden: false,
  }
}

// Estado determinístico do botão seguir na tela de perfil da pessoa e na busca.
export function followButtonState({
  viewerUid,
  targetUid,
  targetProfile,
  follow = null,
  blockedByMe = false,
  viewerHasProfile = true,
}) {
  if (!viewerUid || !targetUid) {
    return { status: 'unavailable', label: 'Indisponível', action: null, tone: 'neutral' }
  }
  if (viewerUid === targetUid) {
    return { status: 'self', label: 'Seu perfil', action: null, tone: 'neutral' }
  }
  if (blockedByMe) {
    return { status: 'blocked', label: 'Bloqueado', action: 'unblock', tone: 'danger' }
  }
  if (!targetProfile) {
    return { status: 'unavailable', label: 'Indisponível', action: null, tone: 'neutral' }
  }
  if (!viewerHasProfile) {
    return { status: 'needs_profile', label: 'Entrar no feed para seguir', action: 'join', tone: 'primary' }
  }
  if (follow?.status === 'accepted') {
    return { status: 'following', label: 'Seguindo', action: 'unfollow', tone: 'secondary' }
  }
  if (follow?.status === 'pending') {
    return { status: 'requested', label: 'Pedido enviado', action: 'cancel', tone: 'secondary' }
  }
  if (targetProfile.private) {
    return { status: 'request', label: 'Pedir para seguir', action: 'follow', tone: 'primary' }
  }
  return { status: 'follow', label: 'Seguir', action: 'follow', tone: 'primary' }
}

function postSortTuple(post) {
  const createdMs = toMillis(post.createdAt) ?? 0
  const date = typeof post.date === 'string' ? post.date : ''
  const key = `${post.authorUid ?? ''}/${post.id ?? ''}`
  return { createdMs, date, key }
}

function comparePostsDesc(a, b) {
  const ta = postSortTuple(a)
  const tb = postSortTuple(b)
  if (tb.createdMs !== ta.createdMs) return tb.createdMs - ta.createdMs
  if (tb.date !== ta.date) return tb.date.localeCompare(ta.date)
  return tb.key.localeCompare(ta.key)
}

function isAfterCursor(post, cursor) {
  if (!cursor) return true
  const t = postSortTuple(post)
  if (t.createdMs !== cursor.createdMs) return t.createdMs < cursor.createdMs
  if (t.date !== cursor.date) return t.date.localeCompare(cursor.date) < 0
  return t.key.localeCompare(cursor.key) < 0
}

// Junta posts de vários autores (próprio + seguidos), remove ocultos e bloqueados, deduplica,
// ordena do mais recente ao mais antigo e pagina por página ou cursor.
export function mergeAndSortFeed(
  buckets,
  { blockedUids = new Set(), pageSize = FEED_PAGE_SIZE, page = 1, cursor = null } = {},
) {
  const blocked = blockedUids instanceof Set ? blockedUids : new Set(blockedUids)
  const seen = new Set()
  const merged = []

  const flat = Array.isArray(buckets)
    ? buckets.flatMap((entry) => (Array.isArray(entry) ? entry : entry ? [entry] : []))
    : []

  for (const post of flat) {
    if (!post || !post.id || !post.authorUid) continue
    if (post.hidden === true) continue
    if (blocked.has(post.authorUid)) continue
    const key = `${post.authorUid}/${post.id}`
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(post)
  }

  merged.sort(comparePostsDesc)

  if (cursor) {
    const remaining = merged.filter((post) => isAfterCursor(post, cursor))
    const items = remaining.slice(0, pageSize)
    const hasMore = remaining.length > pageSize
    const last = items.at(-1)
    return {
      items,
      total: merged.length,
      hasMore,
      nextCursor: hasMore && last ? postSortTuple(last) : null,
    }
  }

  const limit = Math.max(1, page) * Math.max(1, pageSize)
  const items = merged.slice(0, limit)
  const hasMore = merged.length > limit
  const last = items.at(-1)
  return {
    items,
    total: merged.length,
    hasMore,
    nextCursor: hasMore && last ? postSortTuple(last) : null,
  }
}

// Interpreta o caminho salvo em reports/{id} para a moderação saber abrir e agir sobre o conteúdo.
export function parseReportTarget(report) {
  const path = typeof report?.path === 'string' ? report.path.trim() : ''
  const postMatch = path.match(/^social\/([^/]+)\/posts\/([^/]+)$/)
  if (postMatch) {
    return { kind: 'post', authorUid: postMatch[1], postId: postMatch[2], path }
  }
  const profileMatch = path.match(/^profiles\/([^/]+)$/)
  if (profileMatch) {
    return { kind: 'perfil', profileUid: profileMatch[1], path }
  }
  return { kind: report?.kind ?? 'outro', path }
}
