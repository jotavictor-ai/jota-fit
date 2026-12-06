import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { collectionDocuments, serverOrCache } from '@/lib/reads'
import { ALTERNATE_PREFIX, isAlternateProgram } from './alternates'
import { sanitizeProgram } from './model'
import { readProgramV2, commitV2Writes } from '@/lib/jf07-firestore'
import { splitProgram } from '@/lib/jf07-v2'

// Programas em users/{dono}/programs: v1 aninhado, v2 com dias e itens em subcoleções.
// O programa principal é escolhido apenas por users/{dono}.activeProgramId.

function programsOf(ownerUid) {
  return collection(db, 'users', ownerUid, 'programs')
}

function programRef(ownerUid, programId) {
  return doc(db, 'users', ownerUid, 'programs', programId)
}

const withId = (snap) => {
  const { active: _active, ...data } = snap.data()
  void _active
  return { id: snap.id, ...data }
}

async function programFromSnap(snap) {
  if (!snap.exists()) return null
  const data = withId(snap)
  return data.schemaVersion === 2 ? readProgramV2(snap.ref.path, data) : data
}

export function newProgramId(ownerUid) {
  return doc(programsOf(ownerUid)).id
}

// Sinal ruim na academia: em 2,5 s sem resposta, vale o ponteiro que o aparelho já tem.
export async function getActiveProgram(ownerUid) {
  const ref = doc(db, 'users', ownerUid)
  const snap = await serverOrCache(() => getDoc(ref), () => getDocFromCache(ref))
  const id = snap.exists() ? snap.data().activeProgramId : null
  return id ? getProgram(ownerUid, id) : null
}

export async function listAlternatePrograms(ownerUid) {
  const alternate = query(programsOf(ownerUid),
    where(documentId(), '>=', ALTERNATE_PREFIX),
    where(documentId(), '<', 'alt`'))
  const snap = await serverOrCache(() => getDocs(alternate), () => getDocsFromCache(alternate))
  const programs = collectionDocuments(snap, ownerUid, 'alternates').filter((item) => isAlternateProgram(item.id))
  return (await Promise.all(programs.map(programFromSnap)))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export async function getProgram(ownerUid, programId) {
  const ref = programRef(ownerUid, programId)
  const snap = await serverOrCache(
    () => getDoc(ref),
    () => getDocFromCache(ref),
  )
  return programFromSnap(snap)
}

// Criar: gravar v2 em lotes confirmados, depois apontar para o novo programa numa escrita única.
// Editar: createdBy e createdAt permanecem no pai.
export function saveProgram({ ownerUid, programId, program, isNew, author }) {
  const alternate = isAlternateProgram(programId)
  const clean = sanitizeProgram(program)
  const path = programRef(ownerUid, programId).path
  const content = { ...clean, updatedAt: serverTimestamp(), ...(isNew && {
    active: false, createdBy: author.uid, createdByName: author.name, createdAt: serverTimestamp(),
  }) }
  const writes = splitProgram(path, content)
  const commit = commitV2Writes(writes, { updateParent: !isNew }).then(() => (
    isNew && !alternate
      ? updateDoc(doc(db, 'users', ownerUid), { activeProgramId: programId, updatedAt: serverTimestamp() })
      : null
  ))
  return { clean, commit }
}
