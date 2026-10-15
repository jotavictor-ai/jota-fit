import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { ANA, BETO, createEnv, newProfile, newProgram, seed, aluno } from './setup.js'

let env

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
})

afterAll(async () => {
  await env?.cleanup()
})

describe('users/{uid}', () => {
  test('aluno lê o próprio perfil', async () => {
    await assertSucceeds(getDoc(doc(aluno(env, ANA), 'users', ANA)))
  })

  test('dois alunos não se veem', async () => {
    await assertFails(getDoc(doc(aluno(env, ANA), 'users', BETO)))
    await assertFails(getDoc(doc(aluno(env, BETO), 'users', ANA)))
  })

  test('aluno não lista a coleção de usuários', async () => {
    await assertFails(getDocs(collection(aluno(env, ANA), 'users')))
  })

  test('aluno não escreve no perfil de outro', async () => {
    await assertFails(updateDoc(doc(aluno(env, ANA), 'users', BETO), { name: 'Hack', updatedAt: serverTimestamp() }))
  })

  test('primeiro login cria perfil com papel aluno', async () => {
    const db = aluno(env, 'novo')
    await assertSucceeds(setDoc(doc(db, 'users', 'novo'), newProfile('novo', { name: '' })))
  })

  test('não cria perfil já como personal', async () => {
    const db = aluno(env, 'novo')
    await assertFails(setDoc(doc(db, 'users', 'novo'), newProfile('novo', { role: 'personal' })))
  })

  test('não cria perfil com e-mail de outra pessoa ou campo extra', async () => {
    const db = aluno(env, 'novo')
    await assertFails(setDoc(doc(db, 'users', 'novo'), newProfile('novo', { email: 'joao@exemplo.com' })))
    await assertFails(setDoc(doc(db, 'users', 'novo'), newProfile('novo', { xp: 9999 })))
  })

  test('aluno não vira personal', async () => {
    const ref = doc(aluno(env, ANA), 'users', ANA)
    await assertFails(updateDoc(ref, { role: 'personal', updatedAt: serverTimestamp() }))
    await assertFails(setDoc(ref, newProfile(ANA, { role: 'personal' })))
  })

  test('aluno troca o próprio nome, com tipo validado', async () => {
    const ref = doc(aluno(env, ANA), 'users', ANA)
    await assertSucceeds(updateDoc(ref, { name: 'Ana Souza', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { name: 42, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { name: '', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { name: 'Ana', updatedAt: new Date('2020-01-01') }))
  })

  test('aluno não apaga o perfil', async () => {
    await assertFails(deleteDoc(doc(aluno(env, ANA), 'users', ANA)))
  })

  test('dados do aluno: dono lê e escreve, outro aluno não', async () => {
    await assertSucceeds(getDoc(doc(aluno(env, ANA), 'users', ANA, 'foodLogs', 'f1')))
    await assertSucceeds(setDoc(doc(aluno(env, ANA), 'users', ANA, 'foodLogs', 'f2'), { kcal: 200 }))
    await assertSucceeds(setDoc(doc(aluno(env, ANA), 'users', ANA, 'programs', 'p2'), newProgram(ANA, { name: 'Próprio' })))
    await assertFails(getDoc(doc(aluno(env, BETO), 'users', ANA, 'foodLogs', 'f1')))
    await assertFails(setDoc(doc(aluno(env, BETO), 'users', ANA, 'foodLogs', 'f3'), { kcal: 1 }))
  })

  test('anônimo não lê nada', async () => {
    const anon = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anon, 'users', ANA)))
    await assertFails(getDoc(doc(anon, 'users', ANA, 'foodLogs', 'f1')))
    await assertFails(getDoc(doc(anon, 'coachLinks', 'joao_ana')))
    await assertFails(getDocs(collection(anon, 'coachLinks')))
    await assertFails(setDoc(doc(anon, 'users', 'x'), newProfile('x')))
  })

  test('coleção fora do mapa é negada', async () => {
    await assertFails(getDoc(doc(aluno(env, ANA), 'config', 'app')))
    await assertFails(setDoc(doc(aluno(env, ANA), 'exercises', 'e1'), { name: 'Flexão' }))
  })
})
