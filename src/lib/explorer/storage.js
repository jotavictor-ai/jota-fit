// Leitura, sanitização e regras puras dos dados do Explorer (jf.explorer.v1) no app.
// Sem Firebase, sem React: testado diretamente em src/lib/explorer/explorer.test.js.
import { ANSWER_LIMITS, PLACEMENT_TRACK_IDS, QUESTION_KEYS } from './placement.js'

export const STORAGE_KEY = 'jf.explorer.v1'
export const EXPLORER_CHANNELS = ['qr', 'instagram', 'google', 'direto', 'outro']
export const EXPLORER_GOALS = ['barra', 'parada-de-mao', 'muscle-up', 'pistol']

const PAGE_KEY_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
const CAMPAIGN_RE = /^[A-Za-z0-9._-]+$/
const SKILL_ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isIsoText(value) {
  return typeof value === 'string' && value.length >= 10 && value.length <= 40 && !Number.isNaN(Date.parse(value))
}

export function sanitizeOrigin(raw) {
  if (!isRecord(raw)) return null
  const channel = EXPLORER_CHANNELS.includes(raw.channel) ? raw.channel : null
  const page = typeof raw.page === 'string' && raw.page.length >= 1 && raw.page.length <= 60 && PAGE_KEY_RE.test(raw.page)
    ? raw.page
    : null
  if (!channel || !page) return null

  let campaign = null
  if (typeof raw.campaign === 'string') {
    const clean = raw.campaign.trim().slice(0, 60)
    if (clean.length >= 1 && CAMPAIGN_RE.test(clean)) campaign = clean
  }
  const at = isIsoText(raw.at) ? raw.at : new Date().toISOString()
  return { channel, page, campaign, at }
}

export function sanitizeQuiz(raw) {
  if (!isRecord(raw)) return null
  if (!EXPLORER_GOALS.includes(raw.goal)) return null
  if (!isRecord(raw.start) || !isRecord(raw.answers)) return null

  const start = {}
  for (const trackId of PLACEMENT_TRACK_IDS) {
    const id = raw.start[trackId]
    if (typeof id !== 'string' || id.length < 1 || id.length > 48 || !SKILL_ID_RE.test(id)) return null
    start[trackId] = id
  }

  const answers = {}
  for (const key of QUESTION_KEYS) {
    const value = raw.answers[key]
    if (!Number.isInteger(value) || value < 0 || value > ANSWER_LIMITS[key]) return null
    answers[key] = value
  }

  const at = isIsoText(raw.at) ? raw.at : new Date().toISOString()
  return { goal: raw.goal, start, answers, at }
}

export function readExplorerStorage(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!isRecord(parsed) || parsed.v !== 1) return null
    const origin = sanitizeOrigin(parsed.origin)
    const quiz = sanitizeQuiz(parsed.quiz)
    if (!origin && !quiz) return null
    return { v: 1, origin, quiz }
  } catch {
    return null
  }
}

export function clearExplorerStorage(storage = globalThis.localStorage) {
  try {
    storage?.removeItem?.(STORAGE_KEY)
  } catch {
    // Armazenamento indisponível: segue sem erro.
  }
}

// Fallback local apenas para o quiz do cadastro (nunca cria origem do Explorer).
export function writeExplorerQuizFallback(rawQuiz, storage = globalThis.localStorage) {
  const quiz = sanitizeQuiz(rawQuiz)
  if (!quiz) return false
  try {
    const existing = readExplorerStorage(storage)
    const next = { v: 1, quiz }
    if (existing?.origin) next.origin = existing.origin
    storage?.setItem?.(STORAGE_KEY, JSON.stringify(next))
    return true
  } catch {
    return false
  }
}

// Documento users/{uid}/explorer/entrada nascido do teste dentro do cadastro (sem origem do Explorer).
export function buildIntakeQuizEntry(rawQuiz) {
  const quiz = sanitizeQuiz(rawQuiz)
  if (!quiz) return null
  return {
    channel: null,
    page: null,
    campaign: null,
    originAt: null,
    quiz,
  }
}

// Critério robusto para "conta criada agora": `profile.isNew === true` só nasce em openProfile
// (src/lib/profile-startup.js) depois que getDocFromServer(users/{uid}) confirma que o perfil
// ainda não existia e o cria nesta sessão. Contas antigas (mesmo em aparelho novo) nunca recebem isNew.
export function isNewAccount(profile) {
  return profile?.isNew === true
}

// Monta o documento users/{uid}/explorer/entrada (sem createdAt, que vem do servidor).
// - Origem da 1ª visita (channel, page, campaign, originAt): gravada SOMENTE se a conta foi criada agora.
// - Resultado do teste (quiz): gravado se houver.
// - Se nada aplicável existe (ex.: conta antiga que só visitou página pública sem fazer o teste), devolve null.
export function buildExplorerEntry(stored, { isNew = false } = {}) {
  if (!stored) return null
  const origin = isNew ? sanitizeOrigin(stored.origin) : null
  const quiz = sanitizeQuiz(stored.quiz)
  if (!origin && !quiz) return null
  return {
    channel: origin?.channel ?? null,
    page: origin?.page ?? null,
    campaign: origin?.campaign ?? null,
    originAt: origin?.at ?? null,
    quiz: quiz ?? null,
  }
}

// Escolhe o quiz efetivo para os selos no app: combina documento da conta e fallback do localStorage.
// Se o aparelho tiver um teste mais recente (ex.: prévia onde a gravação foi recusada, ou refez o teste),
// o mais recente prevalece.
export function pickEffectiveQuiz(remoteEntry, localStored) {
  const remoteQuiz = sanitizeQuiz(remoteEntry?.quiz)
  const localQuiz = sanitizeQuiz(localStored?.quiz)
  if (!remoteQuiz) return localQuiz
  if (!localQuiz) return remoteQuiz
  return Date.parse(localQuiz.at) > Date.parse(remoteQuiz.at) ? localQuiz : remoteQuiz
}

// Mapa { trackId -> skillId } dos degraus de partida sugeridos pelo teste (ou objeto vazio).
export function placementStartByTrack(quiz) {
  const clean = sanitizeQuiz(quiz)
  return clean ? clean.start : {}
}

// Conjunto de skillIds marcados como "Seu degrau pelo teste".
export function placementStartSet(quiz) {
  return new Set(Object.values(placementStartByTrack(quiz)))
}
