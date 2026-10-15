import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore'

export const PROJECT_ID = 'demo-jotafit'

// Personagens fixos dos testes
export const ANA = 'ana' // aluna
export const BETO = 'beto' // aluno
export const JOAO = 'joao' // personal com vínculo ativo com a Ana
export const PAULA = 'paula' // personal sem vínculo nenhum, com convites

// Tokens de convite (32 caracteres base64url, como os do app)
export function token(label) {
  return label.padEnd(32, '0')
}
export const OPEN = token('paulaOpen') // Paula, aberto, válido
export const EXPIRED = token('paulaExpired') // Paula, aberto, mas vencido
export const REVOKED = token('paulaRevoked') // Paula, revogado
export const USED = token('paulaUsed') // Paula, já usado por outra pessoa
export const JOAO_OPEN = token('joaoOpen') // João, aberto, válido

const DAY = 24 * 60 * 60 * 1000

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

function storedInvite(personalUid, overrides = {}) {
  return {
    personalUid,
    personalName: personalUid,
    note: null,
    status: 'open',
    createdAt: Timestamp.now(),
    expiresAt: Timestamp.fromMillis(Date.now() + 6 * DAY),
    usedBy: null,
    ...overrides,
  }
}

// Convite novo, como o app cria (createdAt do servidor, validade de 7 dias menos uma folga).
export function newInvite(personalUid, overrides = {}) {
  return {
    personalUid,
    personalName: personalUid,
    note: null,
    status: 'open',
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * DAY - 60 * 60 * 1000),
    usedBy: null,
    ...overrides,
  }
}

// Vínculo como o aluno cria ao aceitar.
export function newLink(personalUid, alunoId, inviteToken, overrides = {}) {
  return {
    personalUid,
    alunoId,
    status: 'active',
    inviteToken,
    personalName: personalUid,
    alunoName: alunoId,
    alunoPhotoURL: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// Ana e Beto com perfil; João com vínculo ativo com a Ana; Paula com convites em vários estados.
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
      inviteToken: token('joaoAntigo'),
      personalName: JOAO,
      alunoName: ANA,
      alunoPhotoURL: null,
      createdAt: past,
      updatedAt: past,
    })
    await setDoc(doc(db, 'invites', OPEN), storedInvite(PAULA, { note: 'Beto' }))
    await setDoc(
      doc(db, 'invites', EXPIRED),
      storedInvite(PAULA, { createdAt: past, expiresAt: Timestamp.fromMillis(Date.now() - DAY) }),
    )
    await setDoc(doc(db, 'invites', REVOKED), storedInvite(PAULA, { status: 'revoked' }))
    await setDoc(doc(db, 'invites', USED), storedInvite(PAULA, { status: 'used', usedBy: 'carla' }))
    await setDoc(doc(db, 'invites', JOAO_OPEN), storedInvite(JOAO))
  })
}

export function aluno(env, uid) {
  return env.authenticatedContext(uid, { email: `${uid}@exemplo.com` }).firestore()
}

export function personal(env, uid) {
  return env.authenticatedContext(uid, { email: `${uid}@exemplo.com`, role: 'personal' }).firestore()
}
