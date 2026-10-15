import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { buildNewProfile, cleanName } from '@/lib/profile-model'

function userRef(uid) {
  return doc(db, 'users', uid)
}

export async function ensureProfile(user) {
  const ref = userRef(user.uid)
  const snap = await getDoc(ref)
  if (snap.exists()) return snap.data()
  // Só cria com a resposta do servidor: offline, "não achei no cache" não quer dizer "não existe".
  if (snap.metadata.fromCache) {
    const error = new Error('Perfil indisponível offline')
    error.code = 'unavailable'
    throw error
  }
  await setDoc(ref, buildNewProfile(user, serverTimestamp()))
  const now = new Date()
  return buildNewProfile(user, now)
}

export async function saveName(uid, name) {
  await updateDoc(userRef(uid), { name: cleanName(name), updatedAt: serverTimestamp() })
}
