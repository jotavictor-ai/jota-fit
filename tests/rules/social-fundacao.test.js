// Fundação da onda social (18/12/2026): leitura de turma e membros, índice de turmas, bloqueio e denúncia.
import { afterAll, beforeAll, describe, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore'
import { ANA, BETO, JOAO, aluno, createEnv, personal } from './setup.js'

const CLUB = 'turma-1'
const owner = (env) => env.authenticatedContext('dono', { email: 'joaovs.goncalves1@gmail.com', email_verified: true }).firestore()

describe('fundação social', () => {
  let env
  beforeAll(async () => {
    env = await createEnv()
    await env.clearFirestore()
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await setDoc(doc(db, `clubs/${CLUB}`), { name: 'Turma da manhã', ownerUid: JOAO, ownerName: 'João' })
      await setDoc(doc(db, `clubs/${CLUB}/members/${JOAO}`), { uid: JOAO, name: 'João', photoURL: null, role: 'dono' })
      await setDoc(doc(db, `clubs/${CLUB}/members/${ANA}`), { uid: ANA, name: 'Ana', photoURL: null, role: 'membro' })
      await setDoc(doc(db, `memberships/${ANA}_${CLUB}`), { uid: ANA, clubId: CLUB, clubName: 'Turma da manhã', role: 'membro' })
      await setDoc(doc(db, 'reports/r1'), { reporter: ANA, kind: 'post', path: 'social/beto/posts/p1', ownerUid: BETO, reason: 'spam', note: '', status: 'aberta' })
    })
  })
  afterAll(async () => env?.cleanup())

  test('turma e membros: só quem é da turma lê', async () => {
    await assertSucceeds(getDoc(doc(aluno(env, ANA), `clubs/${CLUB}`)))
    await assertSucceeds(getDocs(collection(personal(env, JOAO), `clubs/${CLUB}/members`)))
    await assertFails(getDoc(doc(aluno(env, BETO), `clubs/${CLUB}`)))
    await assertFails(getDocs(collection(aluno(env, BETO), `clubs/${CLUB}/members`)))
    await assertFails(setDoc(doc(aluno(env, BETO), `clubs/${CLUB}/members/${BETO}`), { uid: BETO }))
  })

  test('índice de turmas: cada um lista só os seus', async () => {
    await assertSucceeds(getDocs(query(collection(aluno(env, ANA), 'memberships'), where('uid', '==', ANA))))
    await assertFails(getDocs(query(collection(aluno(env, BETO), 'memberships'), where('uid', '==', ANA))))
    await assertFails(getDocs(collection(aluno(env, ANA), 'memberships')))
  })

  test('bloqueio: cria em nome próprio, lê e desfaz; o bloqueado não vê', async () => {
    const ana = aluno(env, ANA)
    await assertSucceeds(setDoc(doc(ana, `blocks/${ANA}_${BETO}`), { blocker: ANA, blocked: BETO, at: serverTimestamp() }))
    await assertFails(setDoc(doc(ana, `blocks/${BETO}_${ANA}`), { blocker: BETO, blocked: ANA, at: serverTimestamp() }))
    await assertFails(setDoc(doc(ana, `blocks/${ANA}_${ANA}`), { blocker: ANA, blocked: ANA, at: serverTimestamp() }))
    await assertFails(setDoc(doc(ana, `blocks/${ANA}_x`), { blocker: ANA, blocked: BETO, at: serverTimestamp() }))
    await assertSucceeds(getDocs(query(collection(ana, 'blocks'), where('blocker', '==', ANA))))
    await assertFails(getDoc(doc(aluno(env, BETO), `blocks/${ANA}_${BETO}`)))
    await assertFails(updateDoc(doc(ana, `blocks/${ANA}_${BETO}`), { at: serverTimestamp() }))
    await assertSucceeds(deleteDoc(doc(ana, `blocks/${ANA}_${BETO}`)))
  })

  test('denúncia: qualquer um denuncia em nome próprio; só o João lê e resolve', async () => {
    const base = { kind: 'post', path: 'social/beto/posts/p1', ownerUid: BETO, reason: 'spam', note: 'propaganda', status: 'aberta', at: serverTimestamp() }
    await assertSucceeds(setDoc(doc(aluno(env, ANA), 'reports/r2'), { reporter: ANA, ...base }))
    await assertFails(setDoc(doc(aluno(env, ANA), 'reports/r3'), { reporter: BETO, ...base }))
    await assertFails(setDoc(doc(aluno(env, ANA), 'reports/r4'), { reporter: ANA, ...base, reason: 'nao-gostei' }))
    await assertFails(setDoc(doc(aluno(env, ANA), 'reports/r5'), { reporter: ANA, ...base, status: 'resolvida' }))
    await assertSucceeds(setDoc(doc(aluno(env, ANA), 'reports/r6'), { reporter: ANA, ...base, kind: 'mensagem', path: 'clubs/turma-1/messages/m1', excerpt: 'texto da mensagem' }))
    await assertFails(setDoc(doc(aluno(env, ANA), 'reports/r7'), { reporter: ANA, ...base, excerpt: 'x'.repeat(501) }))
    await assertFails(getDoc(doc(aluno(env, ANA), 'reports/r1')))
    await assertFails(getDoc(doc(personal(env, JOAO), 'reports/r1')))
    await assertSucceeds(getDoc(doc(owner(env), 'reports/r1')))
    await assertSucceeds(updateDoc(doc(owner(env), 'reports/r1'), { status: 'resolvida' }))
    await assertFails(updateDoc(doc(owner(env), 'reports/r1'), { note: 'x' }))
    await assertFails(deleteDoc(doc(owner(env), 'reports/r1')))
  })
})
