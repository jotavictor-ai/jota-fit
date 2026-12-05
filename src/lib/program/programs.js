import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { serverOrCache } from '@/lib/reads'
import { ALTERNATE_PREFIX, isAlternateProgram } from './alternates'
import { pickActive, sanitizeProgram } from './model'

// Programas em users/{dono}/programs: um documento por programa (dias e itens dentro).
// Leitura do treino = os ativos, que normalmente são 1 documento (ativar um desativa os outros).

function programsOf(ownerUid) {
  return collection(db, 'users', ownerUid, 'programs')
}

function programRef(ownerUid, programId) {
  return doc(db, 'users', ownerUid, 'programs', programId)
}

const withId = (snap) => ({ id: snap.id, ...snap.data() })

// Teto de leitura do programa ativo: normalmente vem 1 documento.
const ACTIVE_READ_LIMIT = 5

export function newProgramId(ownerUid) {
  return doc(programsOf(ownerUid)).id
}

// Sem ordenação no servidor (dispensa índice composto): se sobrar mais de um ativo, fica o mais recente.
// Sinal ruim na academia: em 2,5 s sem resposta, vale o que o aparelho já tem.
export async function getActiveProgram(ownerUid) {
  const active = query(programsOf(ownerUid), where('active', '==', true), limit(ACTIVE_READ_LIMIT))
  const snap = await serverOrCache(
    () => getDocs(active),
    () => getDocsFromCache(active),
  )
  return pickActive(snap.docs.map(withId))
}

export async function listAlternatePrograms(ownerUid) {
  const alternate = query(programsOf(ownerUid),
    where(documentId(), '>=', ALTERNATE_PREFIX),
    where(documentId(), '<', 'alt`'))
  const snap = await serverOrCache(() => getDocs(alternate), () => getDocsFromCache(alternate))
  return snap.docs.map(withId).filter((program) => isAlternateProgram(program.id) && !program.active)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export async function getProgram(ownerUid, programId) {
  const ref = programRef(ownerUid, programId)
  const snap = await serverOrCache(
    () => getDoc(ref),
    () => getDocFromCache(ref),
  )
  return snap.exists() ? withId(snap) : null
}

const SERVER_WAIT_MS = 3000

// Ids dos outros programas ativos (para desativar junto ao ativar este). Sem resposta do servidor em
// 3 s (academia sem sinal), vale o que o aparelho já tem em cache: a tela de treino já leu o ativo.
export async function otherActiveIds(ownerUid, programId) {
  const active = query(programsOf(ownerUid), where('active', '==', true))
  const fromServer = getDocs(active)
  fromServer.catch(() => {})
  const fallback = new Promise((resolve) => setTimeout(resolve, SERVER_WAIT_MS)).then(() => getDocsFromCache(active))
  const snap = await Promise.race([fromServer, fallback])
  return snap.docs.map((item) => item.id).filter((id) => id !== programId)
}

// Criar: documento inteiro, nasce ativo e desativa o anterior no mesmo batch (as regras validam o formato).
// Editar: só o conteúdo (createdBy e createdAt ficam como estão, mesmo com a criação ainda na fila offline).
// Offline, o Firestore guarda na fila e o cache local já mostra o programa salvo.
export function saveProgram({ ownerUid, programId, program, isNew, author, deactivate = [] }) {
  const alternate = isAlternateProgram(programId)
  const clean = sanitizeProgram(program)
  const ref = programRef(ownerUid, programId)
  const content = { name: clean.name, goal: clean.goal, days: clean.days, videoUrls: clean.videoUrls, updatedAt: serverTimestamp() }
  const batch = writeBatch(db)
  if (isNew) {
    batch.set(ref, { ...content, active: !alternate, createdBy: author.uid, createdByName: author.name, createdAt: serverTimestamp() })
    for (const id of alternate ? [] : deactivate) {
      batch.update(programRef(ownerUid, id), { active: false, updatedAt: serverTimestamp() })
    }
  } else {
    batch.update(ref, content)
  }
  return { clean, commit: batch.commit() }
}
