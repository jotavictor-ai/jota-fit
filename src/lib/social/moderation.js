// Consultas e ações da fila de moderação (só o João, e-mail verificado).
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { parseReportTarget } from './model'

export async function listReportsByStatus(status = 'aberta', max = 30) {
  const q = query(
    collection(db, 'reports'),
    where('status', '==', status),
    orderBy('at', 'desc'),
    limit(max),
  )
  const snap = await getDocs(q)
  const reports = snap.docs.map((d) => ({ id: d.id, ...d.data() }))

  const enriched = await Promise.all(
    reports.map(async (report) => {
      const parsed = parseReportTarget(report)
      let content = null
      let contentError = false
      // Só post e perfil são lidos (caminhos fixos). Mensagem de conversa vem pelo trecho gravado na denúncia,
      // porque o João não lê conversas de turma nem conversas privadas.
      const ref = parsed.kind === 'post'
        ? doc(db, 'social', parsed.authorUid, 'posts', parsed.postId)
        : parsed.kind === 'perfil'
          ? doc(db, 'profiles', parsed.profileUid)
          : null
      if (ref) {
        try {
          const targetSnap = await getDoc(ref)
          content = targetSnap.exists() ? { id: targetSnap.id, ...targetSnap.data() } : null
        } catch {
          contentError = true
        }
      } else if (report.excerpt) {
        content = { text: report.excerpt }
      }
      return { ...report, target: parsed, content, contentError }
    }),
  )

  return enriched
}

export async function setPostHidden(authorUid, postId, hidden) {
  await updateDoc(doc(db, 'social', authorUid, 'posts', postId), {
    hidden: Boolean(hidden),
    hiddenAt: hidden ? serverTimestamp() : null,
  })
}

export async function setReportStatus(reportId, status) {
  await updateDoc(doc(db, 'reports', reportId), { status })
}
