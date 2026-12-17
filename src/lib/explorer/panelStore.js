// Leitura econômica de explorerStats para o painel do João: uma consulta por período (where date >= início).
// Nunca lê users/*: somente a coleção anônima explorerStats.
import { collection, getDocsFromCache, getDocsFromServer, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { serverOrCache } from '@/lib/reads'

export async function listExplorerStatsSince(startDate, { readServer = getDocsFromServer, readCache = getDocsFromCache } = {}) {
  const statsQuery = query(collection(db, 'explorerStats'), where('date', '>=', startDate))
  const snap = await serverOrCache(
    () => readServer(statsQuery),
    () => readCache(statsQuery),
  )
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }))
}
