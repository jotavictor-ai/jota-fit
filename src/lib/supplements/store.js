// Suplementos e remédios no Firestore: users/{uid}/supplements, supplementDays e stats/supplements.
// Mostrar: o que o aparelho já tem, na hora; o servidor confere em segundo plano (src/lib/reads.js).
// Gravar: offline-first (o cache local já mostra; a fila sobe quando a internet voltar). Marcar e desmarcar
// são deltas no mesmo batch: merge só na chave do item no dia e arrayUnion/arrayRemove no dia do mês do
// resumo. Nunca precisam ler antes e, na fila ou com dois aparelhos, uma marcação não apaga a outra.
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDocs,
  getDocsFromCache,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { toMillis } from '@/lib/invite-model'
import { collectionDocuments, readCacheFirst, serverOrCache } from '@/lib/reads'
import { localDateKey } from '@/lib/training/dates'
import { sanitizeMark, sanitizeSupplement, takenOf } from './model'

const itemsOf = (uid) => collection(db, 'users', uid, 'supplements')
const itemRef = (uid, id) => doc(db, 'users', uid, 'supplements', id)
const dayRef = (uid, date) => doc(db, 'users', uid, 'supplementDays', date)
const statsRef = (uid) => doc(db, 'users', uid, 'stats', 'supplements')

// Em memória: sem as datas do servidor; `since` = o dia (local) do cadastro. Cadastro ainda na fila: hoje.
function toItem(snap) {
  const data = { ...snap.data() }
  const createdAtMs = toMillis(data.createdAt)
  delete data.createdAt
  delete data.updatedAt
  return { ...data, id: snap.id, since: localDateKey(createdAtMs ?? Date.now()) }
}

// A lista: o cache do aparelho na hora (com o servidor conferindo atrás); sem nada no aparelho, o servidor
// com prazo e o cache como reserva.
export async function listSupplements(uid, onServer) {
  const target = itemsOf(uid)
  const listOf = (snap) => collectionDocuments(snap, uid, 'supplements').map(toItem)
  let cached = null
  try {
    const snap = await getDocsFromCache(target)
    if (!snap.empty) cached = listOf(snap)
  } catch {
    cached = null
  }
  if (cached) {
    if (onServer) {
      getDocs(target)
        .then((snap) => {
          if (!snap.metadata.fromCache) onServer(listOf(snap))
        })
        .catch(() => {})
    }
    return cached
  }
  return listOf(
    await serverOrCache(
      () => getDocs(target),
      () => getDocsFromCache(target),
    ),
  )
}

function toDay(snap) {
  if (!snap.exists()) return null
  return { date: snap.id, taken: takenOf(snap.data()) }
}

export async function getSupplementDay(uid, date, onServer) {
  return toDay(await readCacheFirst(dayRef(uid, date), onServer && ((fresh) => onServer(toDay(fresh)))))
}

function toStats(snap) {
  if (!snap.exists()) return null
  const items = snap.data().items
  return { items: items && typeof items === 'object' && !Array.isArray(items) ? items : {} }
}

export async function getSupplementStats(uid, onServer) {
  return toStats(await readCacheFirst(statsRef(uid), onServer && ((fresh) => onServer(toStats(fresh)))))
}

// O delta do resumo (history.statsChange) como o Firestore aplica: meses velhos apagados e o dia do mês
// somado ou tirado com arrayUnion/arrayRemove.
export function statsDelta(change) {
  const items = {}
  const monthsOf = (itemId) => (items[itemId] ??= { monthDays: {} }).monthDays
  for (const { itemId, month } of change.prune) monthsOf(itemId)[month] = deleteField()
  monthsOf(change.itemId)[change.month] = change.taken ? arrayUnion(change.day) : arrayRemove(change.day)
  return items
}

// Marcar (entry = { at }) ou desmarcar (null) o item no dia e, no mesmo batch, o resumo (change ou null).
export function commitMark(uid, { date, itemId, entry, change }) {
  const batch = writeBatch(db)
  batch.set(dayRef(uid, date), { date, taken: { [itemId]: entry ? sanitizeMark(entry) : deleteField() }, updatedAt: serverTimestamp() }, { merge: true })
  if (change) batch.set(statsRef(uid), { items: statsDelta(change), updatedAt: serverTimestamp() }, { merge: true })
  return batch.commit()
}

export function newSupplementId(uid) {
  return doc(itemsOf(uid)).id
}

export function createSupplementDoc(uid, id, item) {
  return setDoc(itemRef(uid, id), { ...sanitizeSupplement(item), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
}

// Editar o cadastro: o documento inteiro menos o createdAt.
export function updateSupplementDoc(uid, id, item) {
  return updateDoc(itemRef(uid, id), { ...sanitizeSupplement(item), updatedAt: serverTimestamp() })
}

// Pausar ou ativar: só o campo (outro aparelho pode ter editado o resto).
export function setSupplementActiveDoc(uid, id, active) {
  return updateDoc(itemRef(uid, id), { active: Boolean(active), updatedAt: serverTimestamp() })
}

// Nova ordem da lista: [{ id, order }] num batch.
export function commitOrder(uid, changes) {
  const batch = writeBatch(db)
  for (const { id, order } of changes) batch.update(itemRef(uid, id), { order, updatedAt: serverTimestamp() })
  return batch.commit()
}

// Apagar: o item e a linha dele no resumo, no mesmo batch. As marcações antigas ficam nos dias.
export function deleteSupplementDoc(uid, id) {
  const batch = writeBatch(db)
  batch.delete(itemRef(uid, id))
  batch.set(statsRef(uid), { items: { [id]: deleteField() }, updatedAt: serverTimestamp() }, { merge: true })
  return batch.commit()
}
