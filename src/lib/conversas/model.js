// Regras puras das conversas (sem Firebase): ids legíveis, validação, bloqueio,
// agrupamento por dia e por pessoa, marcação de não lidas e ordenação da lista.
import { toMillis } from '@/lib/invite-model'
import { daysBetween, formatDayMonth, localDateKey } from '@/lib/training/dates'
import { firstName } from '@/lib/utils'

export const MESSAGE_MAX = 1000
export const AUTHOR_NAME_MAX = 80
export const REPLY_HOURS_MAX = 140
export const PREVIEW_MAX = 90
export const PAGE_SIZE = 50
export const CLUSTER_GAP_MS = 5 * 60 * 1000
export const CHAT_READS_LIMIT = 200
export const CHAT_READS_KEEP = 180

export const NO_PUSH_NOTICE = 'Mensagens não geram notificação no celular por enquanto.'

export const REPLY_HOURS_PRESETS = Object.freeze([
  'Respondo de segunda a sexta, das 8h às 18h',
  'Respondo em dias úteis, até as 20h',
  'Respondo todos os dias, entre 7h e 21h',
])

const SAFE_SEGMENT = /^[A-Za-z0-9_-]{1,128}$/
const SAFE_UID = /^[A-Za-z0-9-]{1,128}$/

// ---------- ids de conversa ----------

export function clubChatId(clubId) {
  if (typeof clubId !== 'string' || !SAFE_SEGMENT.test(clubId)) {
    throw new Error('Identificador de turma inválido')
  }
  return `turma-${clubId}`
}

export function coachPairId(personalUid, alunoUid) {
  if (
    typeof personalUid !== 'string' ||
    typeof alunoUid !== 'string' ||
    !SAFE_UID.test(personalUid) ||
    !SAFE_UID.test(alunoUid) ||
    personalUid === alunoUid
  ) {
    throw new Error('Participantes da conversa privada inválidos')
  }
  return `${personalUid}_${alunoUid}`
}

export function coachChatId(personalUid, alunoUid) {
  return `personal-${coachPairId(personalUid, alunoUid)}`
}

export function parseChatId(chatId) {
  if (typeof chatId !== 'string' || !chatId) return null
  if (chatId.startsWith('turma-')) {
    const clubId = chatId.slice('turma-'.length)
    if (!SAFE_SEGMENT.test(clubId)) return null
    return {
      kind: 'turma',
      chatId,
      clubId,
      collectionPath: `clubs/${clubId}/messages`,
    }
  }
  if (chatId.startsWith('personal-')) {
    const pairId = chatId.slice('personal-'.length)
    const parts = pairId.split('_')
    if (parts.length !== 2) return null
    const [personalUid, alunoUid] = parts
    if (!SAFE_UID.test(personalUid) || !SAFE_UID.test(alunoUid) || personalUid === alunoUid) return null
    return {
      kind: 'personal',
      chatId,
      pairId,
      personalUid,
      alunoUid,
      docPath: `coachChats/${pairId}`,
      collectionPath: `coachChats/${pairId}/messages`,
    }
  }
  return null
}

export function messageDocPath(parsedChat, messageId) {
  if (!parsedChat?.collectionPath || typeof messageId !== 'string' || !messageId || messageId.includes('/')) {
    return null
  }
  return `${parsedChat.collectionPath}/${messageId}`
}

// ---------- texto, autor e horário ----------

export function cleanMessageText(value) {
  return String(value ?? '').replace(/\r\n?/g, '\n').trim()
}

export function validateMessageText(value) {
  const clean = cleanMessageText(value)
  if (!clean) return 'Escreva uma mensagem antes de enviar.'
  if (clean.length > MESSAGE_MAX) return `A mensagem passa do limite de ${MESSAGE_MAX} caracteres.`
  return null
}

export function cleanReplyHours(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

export function validateReplyHours(value) {
  const clean = cleanReplyHours(value)
  if (clean.length > REPLY_HOURS_MAX) return `Use até ${REPLY_HOURS_MAX} caracteres.`
  return null
}

export function formatAuthorName(name, email) {
  const trimmed = String(name ?? '').replace(/\s+/g, ' ').trim()
  if (trimmed) return trimmed.slice(0, AUTHOR_NAME_MAX)
  const local = String(email ?? '').split('@')[0]?.trim()
  if (local) return local.slice(0, AUTHOR_NAME_MAX)
  return 'Participante'
}

export function previewText(text, max = PREVIEW_MAX) {
  const oneLine = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (!oneLine) return ''
  if (oneLine.length <= max) return oneLine
  return `${oneLine.slice(0, Math.max(1, max - 3)).trimEnd()}...`
}

export function replyHoursLabel(replyHours, personalName) {
  const clean = cleanReplyHours(replyHours)
  if (clean) return clean
  const first = firstName(personalName)
  return first ? `${first} responde quando puder.` : 'Responde quando puder.'
}

// ---------- bloqueio, permissões e junção ----------

export function filterBlockedMessages(messages, blockedSet) {
  if (!Array.isArray(messages) || !messages.length) return []
  if (!blockedSet || blockedSet.size === 0) return messages
  return messages.filter((msg) => !blockedSet.has(msg.authorUid))
}

export function canDeleteMessage(message, { myUid, isClubOwner = false, readOnly = false } = {}) {
  if (readOnly || !message?.id || !myUid) return false
  if (isClubOwner) return true
  return message.authorUid === myUid
}

export function canReportMessage(message, { myUid } = {}) {
  if (!message?.id || !myUid || !message.authorUid) return false
  return message.authorUid !== myUid
}

export function messageTimestampMs(message) {
  if (!message) return null
  if (typeof message.atMs === 'number' && Number.isFinite(message.atMs)) return message.atMs
  const fromAt = toMillis(message.at)
  if (fromAt != null) return fromAt
  return null
}

function effectiveTimestampMs(message, fallbackMs) {
  const serverMs = messageTimestampMs(message)
  if (serverMs != null) return serverMs
  if (typeof message?.localAtMs === 'number' && Number.isFinite(message.localAtMs)) return message.localAtMs
  return fallbackMs
}

// Junta páginas antigas com a janela ao vivo (50 últimas): a versão ao vivo vence na duplicata.
export function mergeMessages(olderMessages = [], liveMessages = []) {
  const byId = new Map()
  for (const msg of olderMessages) {
    if (msg?.id) byId.set(msg.id, msg)
  }
  for (const msg of liveMessages) {
    if (msg?.id) byId.set(msg.id, msg)
  }
  const list = [...byId.values()]
  list.sort((a, b) => {
    const aServer = messageTimestampMs(a)
    const bServer = messageTimestampMs(b)
    // Mensagem pendente (sem horário do servidor) fica sempre no fim da fila.
    if (aServer == null && bServer != null) return 1
    if (aServer != null && bServer == null) return -1
    const aTime = aServer ?? a.localAtMs ?? 0
    const bTime = bServer ?? b.localAtMs ?? 0
    if (aTime !== bTime) return aTime - bTime
    return String(a.id).localeCompare(String(b.id))
  })
  return list
}

// ---------- formatação de hora e dia ----------

const timeFormatters = new Map()

export function formatTimeHm(ms, timeZone) {
  if (ms == null || !Number.isFinite(ms)) return ''
  const key = timeZone ?? '__local__'
  if (!timeFormatters.has(key)) {
    const opts = { hour: '2-digit', minute: '2-digit', hour12: false }
    if (timeZone) opts.timeZone = timeZone
    timeFormatters.set(key, new Intl.DateTimeFormat('pt-BR', opts))
  }
  return timeFormatters.get(key).format(new Date(ms))
}

export function formatDayDivider(dateKey, todayKey) {
  const diff = daysBetween(dateKey, todayKey)
  if (diff === 0) return 'Hoje'
  if (diff === 1) return 'Ontem'
  const dayMonth = formatDayMonth(dateKey)
  if (dateKey.slice(0, 4) === todayKey.slice(0, 4)) return dayMonth
  return `${dayMonth} de ${dateKey.slice(0, 4)}`
}

export function formatListTimestamp(ms, nowMs = Date.now(), timeZone) {
  if (ms == null || !Number.isFinite(ms)) return ''
  const dateKey = localDateKey(ms, timeZone)
  const todayKey = localDateKey(nowMs, timeZone)
  const diff = daysBetween(dateKey, todayKey)
  if (diff === 0) return formatTimeHm(ms, timeZone)
  if (diff === 1) return 'Ontem'
  return formatDayMonth(dateKey)
}

// ---------- agrupamento por dia e por pessoa ----------

export function groupMessages(messages, { myUid, nowMs = Date.now(), timeZone, gapMs = CLUSTER_GAP_MS } = {}) {
  if (!Array.isArray(messages) || messages.length === 0) return []
  const todayKey = localDateKey(nowMs, timeZone)
  const days = []

  for (const msg of messages) {
    const serverMs = messageTimestampMs(msg)
    const ms = effectiveTimestampMs(msg, nowMs)
    const dateKey = localDateKey(ms, timeZone)
    const pending = Boolean(msg.pending || serverMs == null)
    const timeLabel = pending && serverMs == null ? '' : formatTimeHm(ms, timeZone)

    let day = days.at(-1)
    if (!day || day.dateKey !== dateKey) {
      day = { dateKey, label: formatDayDivider(dateKey, todayKey), groups: [] }
      days.push(day)
    }

    const lastGroup = day.groups.at(-1)
    const lastMsg = lastGroup?.messages.at(-1)
    const withinGap = lastMsg != null && Math.abs(ms - lastMsg._ms) <= gapMs
    const sameAuthor = lastGroup && lastGroup.authorUid === msg.authorUid

    const item = {
      ...msg,
      atMs: serverMs,
      _ms: ms,
      pending,
      timeLabel,
      isFirstInGroup: true,
      isLastInGroup: true,
    }

    if (sameAuthor && withinGap) {
      lastMsg.isLastInGroup = false
      item.isFirstInGroup = false
      lastGroup.messages.push(item)
    } else {
      day.groups.push({
        key: msg.id || `${dateKey}-${day.groups.length}`,
        authorUid: msg.authorUid,
        authorName: msg.authorName || 'Participante',
        isOwn: Boolean(myUid && msg.authorUid === myUid),
        messages: [item],
      })
    }
  }

  for (const day of days) {
    for (const group of day.groups) {
      for (const item of group.messages) delete item._ms
    }
  }

  return days
}

// ---------- não lidas e ordenação da lista ----------

export function hasUnread({ lastMessageAtMs, lastMessageAuthorUid, lastReadAtMs, myUid, blockedSet } = {}) {
  if (lastMessageAtMs == null || !Number.isFinite(lastMessageAtMs)) return false
  if (myUid && lastMessageAuthorUid === myUid) return false
  if (lastMessageAuthorUid && blockedSet?.has(lastMessageAuthorUid)) return false
  if (lastReadAtMs == null || !Number.isFinite(lastReadAtMs)) return true
  return lastMessageAtMs > lastReadAtMs
}

export function countUnread(conversations = []) {
  let total = 0
  for (const item of conversations) {
    if (item?.unread) total += 1
  }
  return total
}

export function nextReadTimestamp(nowMs = Date.now(), latestMessageAtMs = null) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now()
  const latest = Number.isFinite(latestMessageAtMs) ? latestMessageAtMs : 0
  return Math.max(now, latest)
}

export function pruneChatReads(chatsMap = {}, nextChatId, nextAtMs, keep = CHAT_READS_KEEP) {
  const merged = { ...(chatsMap ?? {}) }
  if (nextChatId && Number.isFinite(nextAtMs)) {
    const prev = Number(merged[nextChatId] ?? 0)
    merged[nextChatId] = Math.max(prev, nextAtMs)
  }
  const entries = Object.entries(merged).filter(([, ts]) => typeof ts === 'number' && Number.isFinite(ts))
  if (entries.length <= keep) return Object.fromEntries(entries)
  entries.sort((a, b) => b[1] - a[1])
  return Object.fromEntries(entries.slice(0, keep))
}

export function sortConversations(items = []) {
  return [...items].sort((a, b) => {
    const aTime = a.lastMessageAtMs ?? null
    const bTime = b.lastMessageAtMs ?? null
    if (aTime != null && bTime != null && aTime !== bTime) return bTime - aTime
    if (aTime != null && bTime == null) return -1
    if (aTime == null && bTime != null) return 1
    return String(a.title ?? '').localeCompare(String(b.title ?? ''), 'pt-BR')
  })
}
