import { doc, getDocFromCache, getDocFromServer, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { buildNewProfile, cleanName } from '@/lib/profile-model'
import { openProfile } from '@/lib/profile-startup'
import { markStartup } from '@/lib/startup-performance'

function userRef(uid) {
  return doc(db, 'users', uid)
}

export function ensureProfile(user, onFresh) {
  const ref = userRef(user.uid)
  return openProfile(user, {
    getCached: () => getDocFromCache(ref),
    getServer: () => getDocFromServer(ref),
    create: (owner) => setDoc(ref, buildNewProfile(owner, serverTimestamp())),
    onFresh,
    mark: markStartup,
  })
}

export async function saveName(uid, name) {
  await updateDoc(userRef(uid), { name: cleanName(name), updatedAt: serverTimestamp() })
}
