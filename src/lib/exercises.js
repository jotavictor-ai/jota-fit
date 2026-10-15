import { collection, doc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { buildOwnExercise } from '@/lib/exercise-model'

// Exercícios próprios (fora do catálogo) em users/{uid}/exercises: só o dono lê e escreve.
// Mesma forma do item do catálogo + custom: true.

function exercisesOf(uid) {
  return collection(db, 'users', uid, 'exercises')
}

export async function listOwnExercises(uid) {
  const snap = await getDocs(exercisesOf(uid))
  return snap.docs.map((item) => ({ id: item.id, ...item.data(), custom: true }))
}

// O id existe na hora (mesmo offline); `commit` resolve quando o servidor confirma.
export function createOwnExercise(uid, fields) {
  const data = buildOwnExercise(fields)
  const ref = doc(exercisesOf(uid))
  const commit = setDoc(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  return { exercise: { id: ref.id, ...data }, commit }
}
