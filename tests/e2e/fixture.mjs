/* global process, fetch, URL */
import { readFileSync } from 'node:fs'
import { snapshotOf, defaultsFor } from '../../src/lib/program/model.js'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8180'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9199'

const PROJECT = 'demo-jotafit'
export const PEOPLE = {
  aluno: { uid: 'e2eAluno', email: 'aluno-e2e@jotafit.test', name: 'Ana Teste' },
  outro: { uid: 'e2eOutro', email: 'outro-e2e@jotafit.test', name: 'Rui Teste' },
  personal: { uid: 'e2ePersonal', email: 'personal-e2e@jotafit.test', name: 'João Teste' },
}

let app
let db

export async function firestore() {
  if (!db) {
    const { initializeApp } = await import('firebase-admin/app')
    const { getFirestore } = await import('firebase-admin/firestore')
    app = initializeApp({ projectId: PROJECT }, 'jotafit-e2e')
    db = getFirestore(app)
  }
  return db
}

export async function seed() {
  const reset = await Promise.all([
    fetch(`http://127.0.0.1:8180/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' }),
    fetch(`http://127.0.0.1:9199/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' }),
  ])
  for (const response of reset) if (!response.ok) throw new Error(`Emulador indisponível: ${response.status}`)
  const { getAuth } = await import('firebase-admin/auth')
  const { Timestamp } = await import('firebase-admin/firestore')
  const database = await firestore()
  const now = Timestamp.now()
  for (const [role, person] of Object.entries(PEOPLE)) {
    await getAuth(app).createUser({ uid: person.uid, email: person.email, displayName: person.name, emailVerified: true })
    if (role === 'personal') await getAuth(app).setCustomUserClaims(person.uid, { role: 'personal' })
    await database.doc(`users/${person.uid}`).set({ name: person.name, email: person.email, photoURL: null, role: role === 'personal' ? 'personal' : 'aluno', createdAt: now, updatedAt: now })
  }
  const exercise = JSON.parse(readFileSync(new URL('../../public/catalog/exercises.v1.json', import.meta.url))).items.find((item) => item.id === 'push-up')
  if (!exercise) throw new Error('Exercício push-up ausente do catálogo')
  const ex = snapshotOf(exercise)
  await database.doc(`users/${PEOPLE.aluno.uid}/programs/pE2e`).set({
    name: 'Treino de Teste', goal: 'Força', active: true,
    createdBy: PEOPLE.aluno.uid, createdByName: PEOPLE.aluno.name,
    days: [{ id: 'dA', name: 'Treino A', focus: 'Peito', items: [{ id: 'i1', exerciseId: exercise.id, ex, ...defaultsFor(ex), sets: 1, repMin: 5, repMax: 5, restSec: 0 }] }],
    videoUrls: [], createdAt: now, updatedAt: now,
  })
  await database.doc(`coachLinks/${PEOPLE.personal.uid}_${PEOPLE.aluno.uid}`).set({
    personalUid: PEOPLE.personal.uid, alunoId: PEOPLE.aluno.uid, status: 'active',
    inviteToken: 'e2eInviteToken'.padEnd(32, 'x'), personalName: PEOPLE.personal.name,
    alunoName: PEOPLE.aluno.name, alunoPhotoURL: null, createdAt: now, updatedAt: now,
  })
  // Com Ana, 21 vínculos exercitam o limite de 20 e a página seguinte de JF-08.
  for (let index = 1; index <= 20; index += 1) {
    const id = `e2eTurma${String(index).padStart(2, '0')}`
    const name = `Aluno ${String(index).padStart(2, '0')}`
    const createdAt = Timestamp.fromMillis(now.toMillis() - index * 60_000)
    await database.doc(`users/${id}`).set({ name, email: `${id}@jotafit.test`, photoURL: null, role: 'aluno', createdAt, updatedAt: now })
    await database.doc(`coachLinks/${PEOPLE.personal.uid}_${id}`).set({
      personalUid: PEOPLE.personal.uid, alunoId: id, status: 'active',
      inviteToken: `e2eInvite${index}`.padEnd(32, 'x'), personalName: PEOPLE.personal.name,
      alunoName: name, alunoPhotoURL: null, createdAt, updatedAt: now,
    })
  }
  await database.doc(`coachLinks/${PEOPLE.personal.uid}_e2ePausado`).set({
    personalUid: PEOPLE.personal.uid, alunoId: 'e2ePausado', status: 'paused',
    inviteToken: 'e2ePausado'.padEnd(32, 'x'), personalName: PEOPLE.personal.name,
    alunoName: 'Aluno Pausado', alunoPhotoURL: null,
    createdAt: Timestamp.fromMillis(now.toMillis() - 21 * 60_000), updatedAt: now,
  })
}
