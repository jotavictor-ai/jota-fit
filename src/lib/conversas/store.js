// Leitura, escuta ao vivo e escrita das conversas no Firestore.
// Consultas baratas e sem índices compostos novos (só filtro de campo único,
// orderBy em subcoleção ou índices já existentes de coachLinks).
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  writeBatch,
} from 'firebase/firestore'
import { listMyCoaches, listStudents } from '@/lib/coach'
import { db } from '@/lib/firebase'
import { toMillis } from '@/lib/invite-model'
import { collectionDocuments, serverOrCache, unavailableError } from '@/lib/reads'
import { settleWrite } from '@/lib/writes'
import {
  PAGE_SIZE,
  cleanMessageText,
  cleanReplyHours,
  formatAuthorName,
  previewText,
  pruneChatReads,
} from './model'

const withId = (snap) => ({ id: snap.id, ...snap.data() })

// Mantém a ordem local de mensagens pendentes (offline, ainda sem timestamp do servidor).
const pendingLocalTimes = new Map()

function rememberPendingTime(id) {
  let ts = pendingLocalTimes.get(id)
  if (ts == null) {
    ts = Date.now()
    pendingLocalTimes.set(id, ts)
  }
  return ts
}

function mapMessageDoc(snap) {
  const data = snap.data()
  const atMs = toMillis(data.at)
  const pending = snap.metadata.hasPendingWrites || atMs == null
  const localAtMs = pending ? rememberPendingTime(snap.id) : atMs
  if (!pending) pendingLocalTimes.delete(snap.id)
  return {
    id: snap.id,
    authorUid: data.authorUid,
    authorName: data.authorName,
    text: data.text,
    at: data.at ?? null,
    atMs,
    localAtMs,
    pending,
    fromCache: snap.metadata.fromCache,
  }
}

function readDocSafe(ref) {
  return serverOrCache(
    () => getDoc(ref),
    () => getDocFromCache(ref),
  )
}

// ---------- lista de conversas ----------

export async function listMyMemberships(uid) {
  const snap = await getDocs(
    query(collection(db, 'memberships'), where('uid', '==', uid), limit(30)),
  )
  return collectionDocuments(snap, uid, 'memberships').map(withId)
}

export async function listChatDirectory(uid, role) {
  const tasks = [listMyMemberships(uid), listMyCoaches(uid)]
  if (role === 'personal') tasks.push(listStudents(uid, { size: 50 }))
  const [memberships, coachLinks, studentPage] = await Promise.all(tasks)
  return {
    memberships,
    coachLinks,
    studentLinks: studentPage?.links ?? [],
  }
}

export function subscribeMyCoachChats(uid, role, onData, onError) {
  const asAluno = new Map()
  const asPersonal = new Map()
  let alunoReady = false
  let personalReady = role !== 'personal'

  function emit() {
    if (!alunoReady || !personalReady) return
    const merged = new Map(asAluno)
    for (const [id, data] of asPersonal) merged.set(id, data)
    onData(merged)
  }

  const unsubs = []
  unsubs.push(
    onSnapshot(
      query(collection(db, 'coachChats'), where('alunoUid', '==', uid), limit(50)),
      (snap) => {
        asAluno.clear()
        for (const d of snap.docs) asAluno.set(d.id, withId(d))
        alunoReady = true
        emit()
      },
      (err) => onError?.(err),
    ),
  )

  if (role === 'personal') {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'coachChats'), where('personalUid', '==', uid), limit(50)),
        (snap) => {
          asPersonal.clear()
          for (const d of snap.docs) asPersonal.set(d.id, withId(d))
          personalReady = true
          emit()
        },
        (err) => onError?.(err),
      ),
    )
  }

  return () => {
    for (const unsub of unsubs) unsub()
  }
}

export function subscribeClubLastMessage(clubId, hasBlocks, onData, onError) {
  const fetchLimit = hasBlocks ? 15 : 1
  return onSnapshot(
    query(collection(db, 'clubs', clubId, 'messages'), orderBy('at', 'desc'), limit(fetchLimit)),
    { includeMetadataChanges: true },
    (snap) => {
      onData(snap.docs.map(mapMessageDoc))
    },
    (err) => onError?.(err),
  )
}

// Fallback leve quando um vínculo ativo ainda não tem documento pai em coachChats
// (ex.: conversa semeada ou criada só na subcoleção).
export function subscribeCoachChatLastMessage(pairId, hasBlocks, onData, onError) {
  const fetchLimit = hasBlocks ? 15 : 1
  return onSnapshot(
    query(collection(db, 'coachChats', pairId, 'messages'), orderBy('at', 'desc'), limit(fetchLimit)),
    { includeMetadataChanges: true },
    (snap) => {
      onData(snap.docs.map(mapMessageDoc))
    },
    (err) => onError?.(err),
  )
}

// ---------- leituras (marca de não lida) ----------

export function subscribeChatReads(uid, onData, onError) {
  return onSnapshot(
    doc(db, 'chatReads', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data().chats ?? {}) : {})
    },
    (err) => onError?.(err),
  )
}

export function markChatRead(uid, currentChatsMap, chatId, atMs) {
  if (!uid || !chatId || !Number.isFinite(atMs)) return Promise.resolve()
  const prev = Number(currentChatsMap?.[chatId] ?? 0)
  if (prev >= atMs) return Promise.resolve()
  const chats = pruneChatReads(currentChatsMap, chatId, atMs)
  return setDoc(doc(db, 'chatReads', uid), {
    chats,
    updatedAt: serverTimestamp(),
  }).catch(() => {
    // Leitura é otimista: se falhar por rede ou permissão transitória, tenta de novo ao abrir.
  })
}

// ---------- horário de resposta do personal ----------

export function subscribeChatSettings(personalUid, onData, onError) {
  if (!personalUid) {
    onData('')
    return () => {}
  }
  return onSnapshot(
    doc(db, 'chatSettings', personalUid),
    (snap) => {
      onData(snap.exists() ? (snap.data().replyHours ?? '') : '')
    },
    (err) => onError?.(err),
  )
}

export function saveChatSettings(personalUid, replyHours, { online = true, onLateError } = {}) {
  const clean = cleanReplyHours(replyHours)
  const commit = setDoc(doc(db, 'chatSettings', personalUid), {
    replyHours: clean,
    updatedAt: serverTimestamp(),
  })
  return settleWrite(commit, { ms: online ? 2200 : 300, onLateError })
}

// ---------- contexto da sala ----------

export async function loadChatContext(parsed, myUid) {
  if (!parsed || !myUid) {
    const err = new Error('Conversa inválida.')
    err.code = 'not-found'
    throw err
  }

  if (parsed.kind === 'turma') {
    const clubSnap = await readDocSafe(doc(db, 'clubs', parsed.clubId))
    if (!clubSnap.exists()) {
      const err = new Error('Turma não encontrada.')
      err.code = 'not-found'
      throw err
    }
    const club = clubSnap.data()
    return {
      kind: 'turma',
      chatId: parsed.chatId,
      title: club.name || 'Turma',
      subtitle: club.ownerName ? `Turma de ${club.ownerName}` : 'Conversa da turma',
      personalUid: club.ownerUid ?? null,
      personalName: club.ownerName ?? '',
      isClubOwner: club.ownerUid === myUid,
      readOnly: false,
      otherPhotoURL: null,
      meta: null,
    }
  }

  // Conversa privada personal-aluno
  if (myUid !== parsed.personalUid && myUid !== parsed.alunoUid) {
    const err = new Error('Sem permissão para esta conversa.')
    err.code = 'permission-denied'
    throw err
  }

  let linkSnap = null
  let chatSnap = null
  const [linkResult, chatResult] = await Promise.allSettled([
    readDocSafe(doc(db, 'coachLinks', parsed.pairId)),
    readDocSafe(doc(db, 'coachChats', parsed.pairId)),
  ])

  if (linkResult.status === 'fulfilled') linkSnap = linkResult.value
  if (chatResult.status === 'fulfilled') chatSnap = chatResult.value

  // Se os dois falharam por permissão ou rede, repassa o erro real.
  if (!linkSnap && !chatSnap) {
    throw linkResult.reason || chatResult.reason
  }

  const link = linkSnap?.exists() ? linkSnap.data() : null
  const chatDoc = chatSnap?.exists() ? chatSnap.data() : null

  if (!link && !chatDoc) {
    const err = new Error('Sem vínculo ativo para esta conversa.')
    err.code = 'permission-denied'
    throw err
  }

  const isPersonalSide = myUid === parsed.personalUid
  const personalName = link?.personalName || chatDoc?.personalName || 'Personal'
  const alunoName = link?.alunoName || chatDoc?.alunoName || 'Aluno'
  const linkActive = link?.status === 'active'

  return {
    kind: 'personal',
    chatId: parsed.chatId,
    title: isPersonalSide ? alunoName : personalName,
    subtitle: isPersonalSide
      ? (linkActive ? 'Aluno com vínculo ativo' : 'Vínculo encerrado')
      : (linkActive ? 'Seu personal' : 'Vínculo encerrado'),
    personalUid: parsed.personalUid,
    personalName,
    alunoName,
    isClubOwner: false,
    readOnly: !linkActive,
    otherPhotoURL: isPersonalSide ? (link?.alunoPhotoURL ?? null) : null,
    meta: { personalName, alunoName },
  }
}

// ---------- mensagens ao vivo e paginação ----------

// Caminho das mensagens com segmentos fixos (o gerador de docs/MODELO-DE-DADOS.md lista cada coleção que o app usa).
function messagesCollection(collectionPath) {
  const [root, id, leaf] = String(collectionPath).split('/')
  if (leaf !== 'messages' || !id) throw new Error('Conversa inválida.')
  if (root === 'clubs') return collection(db, 'clubs', id, 'messages')
  if (root === 'coachChats') return collection(db, 'coachChats', id, 'messages')
  throw new Error('Conversa inválida.')
}

export function subscribeLatestMessages(collectionPath, onUpdate, onError) {
  const q = query(messagesCollection(collectionPath), orderBy('at', 'desc'), limit(PAGE_SIZE))
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const messages = snap.docs.map(mapMessageDoc).reverse()
      onUpdate({
        messages,
        oldestSnap: snap.docs.at(-1) ?? null,
        hasMore: snap.docs.length === PAGE_SIZE,
        fromCache: snap.metadata.fromCache,
      })
    },
    (err) => onError?.(err),
  )
}

export async function loadOlderMessages(collectionPath, cursorSnap) {
  if (!cursorSnap) return { messages: [], cursor: null, hasMore: false }
  const q = query(
    messagesCollection(collectionPath),
    orderBy('at', 'desc'),
    startAfter(cursorSnap),
    limit(PAGE_SIZE),
  )
  const snap = await getDocs(q)
  if (snap.empty && snap.metadata.fromCache) throw unavailableError()
  return {
    messages: snap.docs.map(mapMessageDoc).reverse(),
    cursor: snap.docs.at(-1) ?? null,
    hasMore: snap.docs.length === PAGE_SIZE,
  }
}

// ---------- enviar e apagar ----------

export async function sendChatMessage({
  parsed,
  authorUid,
  authorName,
  authorEmail,
  text,
  meta,
  online = true,
  onLateError,
}) {
  const clean = cleanMessageText(text)
  const safeName = formatAuthorName(authorName, authorEmail)
  const msgRef = doc(messagesCollection(parsed.collectionPath))
  pendingLocalTimes.set(msgRef.id, Date.now())

  const payload = {
    authorUid,
    authorName: safeName,
    text: clean,
    at: serverTimestamp(),
  }

  let commit
  if (parsed.kind === 'turma') {
    commit = setDoc(msgRef, payload)
  } else {
    const batch = writeBatch(db)
    batch.set(msgRef, payload)
    batch.set(doc(db, 'coachChats', parsed.pairId), {
      personalUid: parsed.personalUid,
      alunoUid: parsed.alunoUid,
      personalName: formatAuthorName(meta?.personalName, null),
      alunoName: formatAuthorName(meta?.alunoName, null),
      lastMessageText: previewText(clean, 140),
      lastMessageAuthorUid: authorUid,
      lastMessageAuthorName: safeName,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    commit = batch.commit()
  }

  try {
    const status = await settleWrite(commit, { ms: online ? 1800 : 250, onLateError })
    return { id: msgRef.id, status }
  } catch (err) {
    pendingLocalTimes.delete(msgRef.id)
    throw err
  }
}

export function deleteChatMessage({
  parsed,
  messageId,
  wasLatest = false,
  fallbackLast = null,
  meta = null,
  online = true,
  onLateError,
}) {
  const msgRef = doc(messagesCollection(parsed.collectionPath), messageId)
  let commit

  if (parsed.kind === 'personal' && wasLatest && meta) {
    const batch = writeBatch(db)
    batch.delete(msgRef)
    batch.set(doc(db, 'coachChats', parsed.pairId), {
      personalUid: parsed.personalUid,
      alunoUid: parsed.alunoUid,
      personalName: formatAuthorName(meta.personalName, null),
      alunoName: formatAuthorName(meta.alunoName, null),
      lastMessageText: fallbackLast ? previewText(fallbackLast.text, 140) : null,
      lastMessageAuthorUid: fallbackLast?.authorUid ?? null,
      lastMessageAuthorName: fallbackLast ? formatAuthorName(fallbackLast.authorName, null) : null,
      lastMessageAt: fallbackLast?.at ?? null,
      updatedAt: serverTimestamp(),
    })
    commit = batch.commit()
  } else {
    commit = deleteDoc(msgRef)
  }

  return settleWrite(commit, { ms: online ? 1800 : 250, onLateError })
}
