import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { cleanNote, generateToken, inviteExpiry, linkId } from '@/lib/invite-model'
import { collectionDocuments, unavailableError } from '@/lib/reads'

// Personal, alunos e convites. Uma query por coleção nas listas (cada documento lido é cobrado).

function inviteRef(token) {
  return doc(db, 'invites', token)
}

function linkRef(personalUid, alunoId) {
  return doc(db, 'coachLinks', linkId(personalUid, alunoId))
}

const withId = (snap) => ({ id: snap.id, ...snap.data() })

// ---------- personal ----------

export async function countActiveStudents(personalUid) {
  const snap = await getCountFromServer(query(
    collection(db, 'coachLinks'),
    where('personalUid', '==', personalUid),
    where('status', '==', 'active'),
  ))
  return snap.data().count
}

export async function createInvite({ personalUid, personalName, note }) {
  const token = generateToken()
  const now = Date.now()
  const expiresAt = Timestamp.fromMillis(inviteExpiry(now))
  const data = {
    personalUid,
    personalName,
    note: cleanNote(note) || null,
    status: 'open',
    createdAt: serverTimestamp(),
    expiresAt,
    usedBy: null,
  }
  await setDoc(inviteRef(token), data)
  return { ...data, id: token, createdAt: Timestamp.fromMillis(now) }
}

export async function listOpenInvites(personalUid) {
  const snap = await getDocs(
    query(
      collection(db, 'invites'),
      where('personalUid', '==', personalUid),
      where('status', '==', 'open'),
      orderBy('createdAt', 'desc'),
    ),
  )
  return collectionDocuments(snap, personalUid, 'invites').map(withId)
}

export function revokeInvite(token) {
  return updateDoc(inviteRef(token), { status: 'revoked' })
}

export function deleteInvite(token) {
  return deleteDoc(inviteRef(token))
}

export async function listStudents(personalUid, { cursor = null, size } = {}) {
  const paged = Number.isInteger(size) && size > 0
  const snap = await getDocs(
    query(
      collection(db, 'coachLinks'),
      where('personalUid', '==', personalUid),
      orderBy('createdAt', 'desc'),
      ...(cursor ? [startAfter(cursor)] : []),
      ...(paged ? [limit(size + 1)] : []),
    ),
  )
  if (!paged) return collectionDocuments(snap, personalUid, 'students').map(withId)
  if (cursor && snap.empty && snap.metadata.fromCache) throw unavailableError()
  const docs = cursor ? snap.docs : collectionDocuments(snap, personalUid, 'students')
  return { links: docs.slice(0, size).map(withId), cursor: docs.length > size ? docs[size - 1] : null }
}

export async function getStudentLink(personalUid, alunoId) {
  const snap = await getDoc(linkRef(personalUid, alunoId))
  return snap.exists() ? withId(snap) : null
}

// Só com vínculo ativo (as regras negam com o vínculo pausado).
export async function getStudentProfile(alunoId) {
  const snap = await getDoc(doc(db, 'users', alunoId))
  return snap.exists() ? snap.data() : null
}

export function setLinkStatus(personalUid, alunoId, status) {
  return updateDoc(linkRef(personalUid, alunoId), { status, updatedAt: serverTimestamp() })
}

export function removeLink(personalUid, alunoId) {
  return deleteDoc(linkRef(personalUid, alunoId))
}

// ---------- aluno ----------

export async function listMyCoaches(alunoId) {
  const snap = await getDocs(query(collection(db, 'coachLinks'), where('alunoId', '==', alunoId)))
  if (snap.empty && snap.metadata.fromCache) throw unavailableError()
  return snap.docs.map(withId)
}

// Convite + vínculo já existente com quem convidou (para "Você já treina com X").
export async function loadInvite(token, uid) {
  const snap = await getDoc(inviteRef(token))
  if (!snap.exists()) return { invite: null, link: null }
  const invite = withId(snap)
  if (invite.personalUid === uid) return { invite, link: null }
  const link = await getDoc(linkRef(invite.personalUid, uid))
  return { invite, link: link.exists() ? withId(link) : null }
}

// Vínculo e convite usado no mesmo batch: é o que as regras exigem.
export async function acceptInvite({ invite, uid, profile }) {
  const batch = writeBatch(db)
  batch.set(linkRef(invite.personalUid, uid), {
    personalUid: invite.personalUid,
    alunoId: uid,
    status: 'active',
    inviteToken: invite.id,
    personalName: invite.personalName,
    alunoName: profile.name,
    alunoPhotoURL: profile.photoURL ?? null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  batch.update(inviteRef(invite.id), { status: 'used', usedBy: uid })
  await batch.commit()
}
