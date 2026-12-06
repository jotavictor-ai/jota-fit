import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { ANA, BETO, JOAO, PAULA, aluno, createEnv, personal, seed } from './setup.js'

let env
beforeAll(async () => { env = await createEnv() })
beforeEach(async () => { await env.clearFirestore(); await seed(env) })
afterAll(async () => { await env?.cleanup() })

const profile = (db, uid) => doc(db, 'users', uid)
const pointer = (id) => ({ activeProgramId: id, updatedAt: serverTimestamp() })

test('ponteiro recusa programa inexistente, de outra conta e alteração por personal sem vínculo', async () => {
  await assertFails(updateDoc(profile(aluno(env, ANA), ANA), pointer('inexistente')))
  await assertFails(updateDoc(profile(aluno(env, ANA), ANA), pointer('b1')))
  await assertFails(updateDoc(profile(personal(env, PAULA), ANA), pointer('p1')))
})

test('personal vinculado troca só o ponteiro para programa existente da aluna', async () => {
  const db = personal(env, JOAO)
  await assertSucceeds(updateDoc(profile(db, ANA), pointer('p1')))
  expect((await getDoc(profile(aluno(env, ANA), ANA))).data().activeProgramId).toBe('p1')
  await assertFails(updateDoc(profile(db, ANA), { name: 'Outro', updatedAt: serverTimestamp() }))
  await assertFails(updateDoc(profile(aluno(env, BETO), ANA), pointer('p1')))
})
