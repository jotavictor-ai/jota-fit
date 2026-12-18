// Fundação da onda social (FROZEN): denúncia e lista de bloqueados, usadas por SOCIAL e CONVERSAS.
// Regras em firestore.rules (seção da fundação). A frente SOCIAL faz bloquear/desbloquear e a fila de moderação;
// estas funções não mudam de assinatura sem a A.N.A.
import { useQuery } from '@tanstack/react-query'
import { addDoc, collection, getDocs, query, serverTimestamp, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'

export const REPORT_KINDS = Object.freeze(['post', 'perfil', 'mensagem'])
export const REPORT_REASONS = Object.freeze({
  spam: 'Spam ou propaganda',
  ofensivo: 'Ofensa ou ataque',
  improprio: 'Conteúdo impróprio',
  outro: 'Outro motivo',
})

// Denúncia: vai para a fila que só o João lê (/painel). `path` = caminho do documento denunciado.
// `excerpt` = trecho do conteúdo denunciado (a mensagem de uma conversa que o João não lê), até 500 caracteres.
export function reportContent(uid, { kind, path, ownerUid, reason, note = '', excerpt = '' }) {
  if (!REPORT_KINDS.includes(kind)) throw new Error('Tipo de denúncia inválido')
  if (!(reason in REPORT_REASONS)) throw new Error('Motivo inválido')
  return addDoc(collection(db, 'reports'), {
    reporter: uid,
    kind,
    path: String(path).slice(0, 300),
    ownerUid,
    reason,
    note: String(note).trim().slice(0, 300),
    excerpt: String(excerpt ?? '').trim().slice(0, 500),
    status: 'aberta',
    at: serverTimestamp(),
  })
}

export const blockKeys = { mine: (uid) => ['blocks', uid] }

export function blockId(blocker, blocked) {
  return `${blocker}_${blocked}`
}

export async function listMyBlocks(uid) {
  const snap = await getDocs(query(collection(db, 'blocks'), where('blocker', '==', uid)))
  return new Set(snap.docs.map((d) => d.get('blocked')))
}

// Quem EU bloqueei (Set de uids). Em erro de leitura devolve conjunto vazio com `error` preenchido.
export function useMyBlocks(uid) {
  return useQuery({ queryKey: blockKeys.mine(uid), queryFn: () => listMyBlocks(uid), enabled: Boolean(uid) })
}
