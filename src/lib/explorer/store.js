// Persistência de users/{uid}/explorer/entrada no Firestore, com fallback silencioso para localStorage.
// Nunca quebra o login nem o app quando as regras de produção na prévia recusam a leitura ou gravação.
import { doc, getDoc, getDocFromServer, increment, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { localDateKey } from '@/lib/training/dates'
import { buildExplorerEntry, clearExplorerStorage, readExplorerStorage } from './storage'

const STAT_CAMPAIGN_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/

function entryRef(uid) {
  return doc(db, 'users', uid, 'explorer', 'entrada')
}

function normalizeStatCampaign(channel, campaign) {
  if (channel !== 'qr' || typeof campaign !== 'string') return null
  const clean = campaign.trim().toLowerCase()
  if (clean.length < 1 || clean.length > 40) return null
  return STAT_CAMPAIGN_RE.test(clean) ? clean : null
}

// Monta docId e campos do contador anônimo explorerStats para evento `conta` (dia no fuso de Fortaleza).
export function buildAccountStatPayload(entry, { at = Date.now() } = {}) {
  if (!entry?.channel || !entry?.page) return null
  const date = localDateKey(at, 'America/Fortaleza')
  const campaign = normalizeStatCampaign(entry.channel, entry.campaign)
  const baseId = `${date}_conta_${entry.page}_${entry.channel}`
  const docId = campaign ? `${baseId}_${campaign}` : baseId
  const data = {
    date,
    event: 'conta',
    page: entry.page,
    channel: entry.channel,
    ...(campaign ? { campaign } : {}),
  }
  return { docId, data }
}

// Soma 1 em explorerStats quando uma conta nova nasce vinda do Explorer. Falha é sempre silenciosa.
export async function recordExplorerAccount(entry, { writeDoc = setDoc, inc = increment, at = Date.now() } = {}) {
  const stat = buildAccountStatPayload(entry, { at })
  if (!stat) return false
  try {
    await writeDoc(doc(db, 'explorerStats', stat.docId), { ...stat.data, count: inc(1) }, { merge: true })
    return true
  } catch {
    return false
  }
}

export async function readExplorerEntry(uid, { storage = globalThis.localStorage, readDoc = getDoc } = {}) {
  if (!uid) return null
  try {
    const snap = await readDoc(entryRef(uid))
    if (snap?.exists?.()) return snap.data()
  } catch {
    // Prévia com regras antigas (permission-denied) ou sem rede: segue com o localStorage.
  }
  const stored = readExplorerStorage(storage)
  return stored?.quiz ? { channel: null, page: null, campaign: null, originAt: null, quiz: stored.quiz } : null
}

// Grava users/{uid}/explorer/entrada uma única vez depois do login.
// Se já existe no servidor, devolve o existente sem sobrescrever.
// Quando cria a entrada de uma conta nova com origem do Explorer, soma 1 no contador explorerStats (event: 'conta').
// Se a gravação for recusada (ex.: prévia sem as regras novas), mantém jf.explorer.v1 no localStorage e devolve
// o payload local para o app seguir exibindo o selo normalmente.
export async function syncExplorerEntry(
  uid,
  {
    isNew = false,
    storage = globalThis.localStorage,
    getServer = getDocFromServer,
    writeDoc = setDoc,
    writeStat = writeDoc,
    now = serverTimestamp,
    inc = increment,
    statAt = Date.now,
  } = {},
) {
  if (!uid) return { status: 'noop', entry: null }
  const stored = readExplorerStorage(storage)
  const payload = buildExplorerEntry(stored, { isNew })
  if (!payload) return { status: 'noop', entry: null }

  const ref = entryRef(uid)
  try {
    const existing = await getServer(ref)
    if (existing?.exists?.()) {
      return { status: 'exists', entry: existing.data() }
    }
    await writeDoc(ref, { ...payload, createdAt: now() })
    clearExplorerStorage(storage)
    if (isNew && payload.channel && payload.page) {
      await recordExplorerAccount(payload, { writeDoc: writeStat, inc, at: statAt() })
    }
    return { status: 'created', entry: payload }
  } catch {
    // Recusa de regra ou falha de rede: não interrompe o login e preserva o localStorage como fallback.
    return { status: 'fallback', entry: payload }
  }
}
