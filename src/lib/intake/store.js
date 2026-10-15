// Ficha no Firestore: users/{uid}/intake/main (fase 1.5).
// Mostrar: o que o aparelho já tem, na hora; o servidor confere em segundo plano (src/lib/reads.js).
// Gravar: offline-first, o documento inteiro (fim da conversa ou uma resposta editada).
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { readCacheFirst } from '@/lib/reads'

const intakeRef = (uid) => doc(db, 'users', uid, 'intake', 'main')

// Em memória: a data da última gravação em ms (gravação pendente: agora).
function toIntake(snap) {
  if (!snap.exists()) return null
  const data = { ...snap.data() }
  const updatedAtMs = data.updatedAt?.toMillis?.() ?? Date.now()
  delete data.updatedAt
  return { ...data, updatedAtMs }
}

export async function getIntake(uid, onServer) {
  return toIntake(await readCacheFirst(intakeRef(uid), onServer && ((fresh) => onServer(toIntake(fresh)))))
}

export function saveIntakeDoc(uid, intake) {
  return setDoc(intakeRef(uid), { ...intake, updatedAt: serverTimestamp() })
}
