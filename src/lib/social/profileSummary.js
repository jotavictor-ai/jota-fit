// Leitura mínima do estado social para o card do Perfil (mantém o orçamento de JS do Perfil baixo).
import { collection, doc, getCountFromServer, getDoc, getDocFromCache, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { serverOrCache } from '@/lib/reads'

export async function getMySocialSummary(uid) {
  const ref = doc(db, 'profiles', uid)
  const snap = await serverOrCache(
    () => getDoc(ref),
    () => getDocFromCache(ref),
  )
  if (!snap.exists()) return { profile: null, pendingCount: 0 }

  let pendingCount = 0
  try {
    const q = query(collection(db, 'follows'), where('target', '==', uid), where('status', '==', 'pending'))
    const agg = await getCountFromServer(q)
    pendingCount = agg.data().count
  } catch {
    // Offline ou índice indisponível: o card ainda abre e a tela de Privacidade lista os pedidos.
  }
  return { profile: { uid, ...snap.data() }, pendingCount }
}
