// Regras da frente FOTO-PLANO: entitlements/{uid}, aiConsent/{uid} e aiUsage/{uid}_{YYYY-MM}.
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore'
import { ANA, BETO, JOAO, aluno, createEnv, personal } from './setup.js'

const owner = (env) =>
  env.authenticatedContext('dono', { email: 'joaovs.goncalves1@gmail.com', email_verified: true }).firestore()

describe('plano e foto (entitlements, aiConsent e aiUsage)', () => {
  let env
  const past = Timestamp.fromDate(new Date('2026-12-01T12:00:00Z'))

  beforeAll(async () => {
    env = await createEnv()
    await env.clearFirestore()
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await setDoc(doc(db, `entitlements/${ANA}`), { plan: 'pro', since: past, source: 'manual' })
      await setDoc(doc(db, `entitlements/${JOAO}`), { plan: 'equipe', since: past, source: 'manual' })
      await setDoc(doc(db, `aiUsage/${ANA}_2026-11`), { uid: ANA, month: '2026-11', count: 60, updatedAt: past })
    })
  })

  afterAll(async () => env?.cleanup())

  test('entitlements: dono lê o seu (existente ou ausente), não lê o de outros e ninguém lista', async () => {
    const ana = aluno(env, ANA)
    const beto = aluno(env, BETO)

    const anaSnap = await assertSucceeds(getDoc(doc(ana, `entitlements/${ANA}`)))
    expect(anaSnap.data()?.plan).toBe('pro')

    // Documento ausente para o próprio dono devolve snap inexistente (não erro de permissão).
    const betoSnap = await assertSucceeds(getDoc(doc(beto, `entitlements/${BETO}`)))
    expect(betoSnap.exists()).toBe(false)

    // Outras contas (aluno, personal ou dono do app) não leem entitlement alheio pelo cliente.
    await assertFails(getDoc(doc(beto, `entitlements/${ANA}`)))
    await assertFails(getDoc(doc(personal(env, JOAO), `entitlements/${ANA}`)))
    await assertFails(getDoc(doc(owner(env), `entitlements/${ANA}`)))

    // Sem login não lê.
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), `entitlements/${ANA}`)))

    // Ninguém lista a coleção.
    await assertFails(getDocs(collection(ana, 'entitlements')))
    await assertFails(getDocs(collection(owner(env), 'entitlements')))
  })

  test('entitlements: cliente nunca escreve (nem criar, nem editar, nem apagar)', async () => {
    const payload = { plan: 'pro', since: serverTimestamp(), source: 'manual' }
    await assertFails(setDoc(doc(aluno(env, BETO), `entitlements/${BETO}`), payload))
    await assertFails(updateDoc(doc(aluno(env, ANA), `entitlements/${ANA}`), { plan: 'equipe' }))
    await assertFails(deleteDoc(doc(aluno(env, ANA), `entitlements/${ANA}`)))
    await assertFails(setDoc(doc(personal(env, JOAO), `entitlements/${BETO}`), payload))
    await assertFails(setDoc(doc(owner(env), `entitlements/${BETO}`), payload))
  })

  test('aiConsent: só o próprio lê, grava com formato válido, atualiza e revoga; outros nunca acessam', async () => {
    const ana = aluno(env, ANA)
    const beto = aluno(env, BETO)

    // Sem documento ainda: o próprio consegue consultar.
    const before = await assertSucceeds(getDoc(doc(ana, `aiConsent/${ANA}`)))
    expect(before.exists()).toBe(false)

    // Gravação válida pelo dono.
    await assertSucceeds(setDoc(doc(ana, `aiConsent/${ANA}`), { version: '2026-12-v1', acceptedAt: serverTimestamp() }))
    const saved = await assertSucceeds(getDoc(doc(ana, `aiConsent/${ANA}`)))
    expect(saved.data()?.version).toBe('2026-12-v1')

    // Atualização para nova versão pelo dono.
    await assertSucceeds(setDoc(doc(ana, `aiConsent/${ANA}`), { version: '2027-01-v2', acceptedAt: serverTimestamp() }))

    // Validações de schema e timestamp do servidor.
    await assertFails(setDoc(doc(ana, `aiConsent/${ANA}`), { version: '', acceptedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(ana, `aiConsent/${ANA}`), { version: 'v'.repeat(33), acceptedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(ana, `aiConsent/${ANA}`), { version: '2026-12-v1', acceptedAt: past }))
    await assertFails(setDoc(doc(ana, `aiConsent/${ANA}`), { version: '2026-12-v1', acceptedAt: serverTimestamp(), extra: true }))

    // Outra conta não lê, não cria, não atualiza e não apaga.
    await assertFails(getDoc(doc(beto, `aiConsent/${ANA}`)))
    await assertFails(setDoc(doc(beto, `aiConsent/${ANA}`), { version: '2026-12-v1', acceptedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(beto, `aiConsent/${ANA}`)))
    await assertFails(getDocs(collection(ana, 'aiConsent')))

    // Dono pode desistir (revogar apagando o próprio documento).
    await assertSucceeds(deleteDoc(doc(ana, `aiConsent/${ANA}`)))
  })

  test('aiUsage: dono lê e incrementa 1 por vez até 60; não apaga, não zera nem acessa de outro', async () => {
    const ana = aluno(env, ANA)
    const beto = aluno(env, BETO)
    const ref = doc(ana, `aiUsage/${ANA}_2026-12`)

    // Documento ainda inexistente: próprio dono pode consultar; outro não.
    const empty = await assertSucceeds(getDoc(ref))
    expect(empty.exists()).toBe(false)
    await assertFails(getDoc(doc(beto, `aiUsage/${ANA}_2026-12`)))

    // Criar só aceita count == 1 e id coerente.
    await assertFails(setDoc(ref, { uid: ANA, month: '2026-12', count: 0, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(ref, { uid: ANA, month: '2026-12', count: 2, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(ana, `aiUsage/${ANA}_2026-99`), { uid: ANA, month: '2026-99', count: 1, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(ana, `aiUsage/${BETO}_2026-12`), { uid: BETO, month: '2026-12', count: 1, updatedAt: serverTimestamp() }))

    await assertSucceeds(setDoc(ref, { uid: ANA, month: '2026-12', count: 1, updatedAt: serverTimestamp() }))

    // Incremento válido (+1).
    await assertSucceeds(updateDoc(ref, { count: 2, updatedAt: serverTimestamp() }))

    // Não pode pular, diminuir, trocar mês nem apagar para zerar o limite.
    await assertFails(updateDoc(ref, { count: 4, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { count: 1, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { month: '2026-10', count: 3, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(ref))

    // No teto (60 em 2026-11): não permite passar para 61.
    await assertFails(updateDoc(doc(ana, `aiUsage/${ANA}_2026-11`), { count: 61, updatedAt: serverTimestamp() }))

    // Outro usuário não lê nem lista.
    await assertFails(getDoc(doc(beto, `aiUsage/${ANA}_2026-12`)))
    await assertFails(getDocs(collection(ana, 'aiUsage')))
  })
})
