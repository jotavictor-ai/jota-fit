import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore'

export const PROJECT_ID = 'demo-jotafit'

// Personagens fixos dos testes
export const ANA = 'ana' // aluna
export const BETO = 'beto' // aluno
export const JOAO = 'joao' // personal com vínculo ativo com a Ana
export const PAULA = 'paula' // personal sem vínculo nenhum

export async function createEnv() {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(import.meta.dirname, '../../firestore.rules'), 'utf8'),
    },
  })
}

const past = Timestamp.fromDate(new Date('2026-10-01T10:00:00Z'))

export function profile(uid, overrides = {}) {
  return {
    name: uid,
    email: `${uid}@exemplo.com`,
    photoURL: null,
    role: 'aluno',
    createdAt: past,
    updatedAt: past,
    ...overrides,
  }
}

export function newProfile(uid, overrides = {}) {
  return {
    ...profile(uid),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// Ana e Beto com perfil; João com vínculo ativo com a Ana; Paula convidou o Beto.
export async function seed(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'users', ANA), profile(ANA))
    await setDoc(doc(db, 'users', BETO), profile(BETO))
    await setDoc(doc(db, 'users', JOAO), profile(JOAO, { role: 'personal' }))
    await setDoc(doc(db, 'users', PAULA), profile(PAULA, { role: 'personal' }))
    await setDoc(doc(db, 'users', ANA, 'foodLogs', 'f1'), { kcal: 520 })
    await setDoc(doc(db, 'users', ANA, 'programs', 'p1'), { name: 'Força A' })
    await setDoc(doc(db, 'users', BETO, 'foodLogs', 'f1'), { kcal: 300 })
    await setDoc(doc(db, 'coachLinks', `${JOAO}_${ANA}`), {
      personalUid: JOAO,
      alunoId: ANA,
      status: 'active',
      createdAt: past,
      updatedAt: past,
    })
    await setDoc(doc(db, 'coachLinks', `${PAULA}_${BETO}`), {
      personalUid: PAULA,
      alunoId: BETO,
      status: 'invited',
      createdAt: past,
      updatedAt: past,
    })
  })
}

export function aluno(env, uid) {
  return env.authenticatedContext(uid, { email: `${uid}@exemplo.com` }).firestore()
}

export function personal(env, uid) {
  return env.authenticatedContext(uid, { email: `${uid}@exemplo.com`, role: 'personal' }).firestore()
}
