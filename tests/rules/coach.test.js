import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { ANA, BETO, JOAO, PAULA, aluno, createEnv, personal, seed } from './setup.js'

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

function invite(personalUid, alunoId, overrides = {}) {
  return {
    personalUid,
    alunoId,
    status: 'invited',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

describe('personal e aluno', () => {
  test('personal sem vínculo não lê o aluno', async () => {
    const db = personal(env, PAULA)
    await assertFails(getDoc(doc(db, 'users', ANA)))
    await assertFails(getDoc(doc(db, 'users', ANA, 'foodLogs', 'f1')))
  })

  test('personal com convite ainda não aceito não lê o aluno', async () => {
    await assertFails(getDoc(doc(personal(env, PAULA), 'users', BETO)))
  })

  test('personal com vínculo ativo lê o perfil e os dados do aluno', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(getDoc(doc(db, 'users', ANA)))
    await assertSucceeds(getDoc(doc(db, 'users', ANA, 'foodLogs', 'f1')))
    await assertSucceeds(getDocs(collection(db, 'users', ANA, 'programs')))
  })

  test('personal ativo escreve em programs e goals, mas não em foodLogs', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(setDoc(doc(db, 'users', ANA, 'programs', 'p2'), { name: 'Força B' }))
    await assertSucceeds(setDoc(doc(db, 'users', ANA, 'programs', 'p2', 'days', 'd1'), { name: 'Dia 1' }))
    await assertSucceeds(setDoc(doc(db, 'users', ANA, 'goals', 'nutrition'), { kcal: 2200 }))
    await assertFails(setDoc(doc(db, 'users', ANA, 'foodLogs', 'f9'), { kcal: 100 }))
    await assertFails(deleteDoc(doc(db, 'users', ANA, 'foodLogs', 'f1')))
  })

  test('personal ativo não edita o perfil do aluno', async () => {
    await assertFails(updateDoc(doc(personal(env, JOAO), 'users', ANA), { name: 'Outro', updatedAt: serverTimestamp() }))
  })

  test('vínculo ativo não vale sem a claim de personal', async () => {
    // Mesmo uid do João, mas token sem role (papel revogado)
    await assertFails(getDoc(doc(aluno(env, JOAO), 'users', ANA)))
  })

  test('vínculo ativo do João não abre o Beto', async () => {
    await assertFails(getDoc(doc(personal(env, JOAO), 'users', BETO)))
  })
})

describe('coachLinks', () => {
  test('os dois lados leem o vínculo, terceiro não', async () => {
    await assertSucceeds(getDoc(doc(personal(env, JOAO), 'coachLinks', `${JOAO}_${ANA}`)))
    await assertSucceeds(getDoc(doc(aluno(env, ANA), 'coachLinks', `${JOAO}_${ANA}`)))
    await assertFails(getDoc(doc(aluno(env, BETO), 'coachLinks', `${JOAO}_${ANA}`)))
    await assertFails(getDoc(doc(personal(env, PAULA), 'coachLinks', `${JOAO}_${ANA}`)))
  })

  test('personal lista só os próprios vínculos', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(getDocs(query(collection(db, 'coachLinks'), where('personalUid', '==', JOAO))))
    await assertFails(getDocs(collection(db, 'coachLinks')))
  })

  test('consultar vínculo que não existe só se o id te cita', async () => {
    await assertSucceeds(getDoc(doc(personal(env, JOAO), 'coachLinks', `${JOAO}_${BETO}`)))
    await assertFails(getDoc(doc(aluno(env, ANA), 'coachLinks', `${PAULA}_${'carla'}`)))
  })

  test('personal convida (status invited)', async () => {
    await assertSucceeds(setDoc(doc(personal(env, JOAO), 'coachLinks', `${JOAO}_${BETO}`), invite(JOAO, BETO)))
  })

  test('personal não cria vínculo já ativo, em nome de outro ou com id trocado', async () => {
    const db = personal(env, JOAO)
    await assertFails(setDoc(doc(db, 'coachLinks', `${JOAO}_${BETO}`), invite(JOAO, BETO, { status: 'active' })))
    await assertFails(setDoc(doc(db, 'coachLinks', `${PAULA}_${ANA}`), invite(PAULA, ANA)))
    await assertFails(setDoc(doc(db, 'coachLinks', `${JOAO}_${ANA}x`), invite(JOAO, BETO)))
    await assertFails(setDoc(doc(db, 'coachLinks', `${JOAO}_${JOAO}`), invite(JOAO, JOAO)))
  })

  test('aluno não cria vínculo', async () => {
    const db = aluno(env, BETO)
    await assertFails(setDoc(doc(db, 'coachLinks', `${JOAO}_${BETO}`), invite(JOAO, BETO)))
    await assertFails(setDoc(doc(db, 'coachLinks', `${JOAO}_${BETO}`), invite(JOAO, BETO, { status: 'active' })))
  })

  test('aluno aceita convite: invited para active', async () => {
    const ref = doc(aluno(env, BETO), 'coachLinks', `${PAULA}_${BETO}`)
    await assertSucceeds(updateDoc(ref, { status: 'active', updatedAt: serverTimestamp() }))
    // Depois do aceite a Paula passa a ler o Beto
    await assertSucceeds(getDoc(doc(personal(env, PAULA), 'users', BETO)))
  })

  test('aluno não muda outra coisa no vínculo', async () => {
    const ref = doc(aluno(env, BETO), 'coachLinks', `${PAULA}_${BETO}`)
    await assertFails(updateDoc(ref, { status: 'paused', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { status: 'active', personalUid: JOAO, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(ref))
    // Vínculo de outra pessoa
    await assertFails(
      updateDoc(doc(aluno(env, BETO), 'coachLinks', `${JOAO}_${ANA}`), { status: 'paused', updatedAt: serverTimestamp() }),
    )
  })

  test('personal não aceita o próprio convite, mas pausa e retoma vínculo aceito', async () => {
    await assertFails(
      updateDoc(doc(personal(env, PAULA), 'coachLinks', `${PAULA}_${BETO}`), { status: 'active', updatedAt: serverTimestamp() }),
    )
    const ref = doc(personal(env, JOAO), 'coachLinks', `${JOAO}_${ANA}`)
    await assertSucceeds(updateDoc(ref, { status: 'paused', updatedAt: serverTimestamp() }))
    await assertFails(getDoc(doc(personal(env, JOAO), 'users', ANA)))
    await assertSucceeds(updateDoc(ref, { status: 'active', updatedAt: serverTimestamp() }))
  })

  test('personal remove o próprio vínculo, não o de outro', async () => {
    await assertFails(deleteDoc(doc(personal(env, PAULA), 'coachLinks', `${JOAO}_${ANA}`)))
    await assertSucceeds(deleteDoc(doc(personal(env, JOAO), 'coachLinks', `${JOAO}_${ANA}`)))
  })
})
