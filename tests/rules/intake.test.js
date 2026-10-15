import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore'
import { ANA, BETO, JOAO, PAULA, aluno, createEnv, intakeData, personal, seed, seedIntake } from './setup.js'

// Fase 1.5: a ficha que o aluno responde ao entrar (users/{uid}/intake/main). Mesmo padrão dos resumos: só o
// dono escreve, o personal com vínculo ativo lê, chaves fechadas, listas e números em faixa, updatedAt do
// servidor. Um documento só e ninguém apaga.

let env

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await seedIntake(env)
})

afterAll(async () => {
  await env?.cleanup()
})

const intakeRef = (db, owner = ANA, id = 'main') => doc(db, 'users', owner, 'intake', id)

async function pauseJoaoAndAna() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'coachLinks', `${JOAO}_${ANA}`), { status: 'paused' })
  })
}

describe('intake/main: dono', () => {
  test('aluno sem ficha grava a dele ao fim da conversa e lê; refazer sobrescreve', async () => {
    const db = aluno(env, BETO)
    await assertSucceeds(setDoc(intakeRef(db, BETO), intakeData({ sex: 'masculino', weightKg: 82.4, targetWeightKg: null })))
    await assertSucceeds(getDoc(intakeRef(db, BETO)))
    await assertSucceeds(setDoc(intakeRef(db, BETO), intakeData({ goal: 'forca', daysPerWeek: 3 })))
    expect((await getDoc(intakeRef(db, BETO))).data()).toMatchObject({ goal: 'forca', daysPerWeek: 3 })
  })

  test('editar uma resposta: update parcial com updatedAt do servidor; valor fora da lista não', async () => {
    const ref = intakeRef(aluno(env, ANA))
    await assertSucceeds(updateDoc(ref, { daysPerWeek: 5, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref, { limitations: [], limitationsNote: null, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { daysPerWeek: 7, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { goal: 'secar', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { daysPerWeek: 5 }))
  })

  test('chaves fechadas, todas presentes e updatedAt do servidor', async () => {
    const ref = intakeRef(aluno(env, BETO), BETO)
    await assertFails(setDoc(ref, intakeData({ imc: 23 })))
    await assertFails(setDoc(ref, intakeData({ updatedAt: Timestamp.now() })))
    for (const key of ['goal', 'experience', 'daysPerWeek', 'sessionMin', 'setup', 'limitations', 'limitationsNote', 'sex', 'birthYear', 'heightCm', 'weightKg', 'targetWeightKg', 'food', 'foodNote']) {
      const missing = intakeData()
      delete missing[key]
      await assertFails(setDoc(ref, missing))
    }
  })

  test('respostas da lista e números em faixa; opcionais em null ou lista vazia', async () => {
    const ref = intakeRef(aluno(env, BETO), BETO)
    for (const bad of [
      { goal: 'secar' },
      { experience: 'pro' },
      { daysPerWeek: 1 },
      { daysPerWeek: 7 },
      { daysPerWeek: 3.5 },
      { daysPerWeek: '4' },
      { sessionMin: 50 },
      { sessionMin: '60' },
      { setup: [] },
      { setup: ['academia', 'academia'] },
      { setup: ['piscina'] },
      { setup: 'academia' },
      { limitations: ['joelho', 'joelho'] },
      { limitations: ['coracao'] },
      { limitationsNote: 'x'.repeat(281) },
      { limitationsNote: '' },
      { sex: 'outro' },
      { birthYear: 1919 },
      { birthYear: 2021 },
      { birthYear: 1995.5 },
      { heightCm: 99 },
      { heightCm: 251 },
      { weightKg: 29 },
      { weightKg: 301 },
      { weightKg: '82' },
      { targetWeightKg: 10 },
      { food: ['carnivoro'] },
      { food: ['vegetariano', 'vegetariano'] },
      { foodNote: 'x'.repeat(141) },
    ]) {
      await assertFails(setDoc(ref, intakeData(bad)))
    }
    await assertSucceeds(
      setDoc(
        ref,
        intakeData({
          setup: ['academia', 'casa_halteres', 'peso_corporal', 'barra_paralelas'],
          limitations: ['joelho', 'lombar', 'ombro', 'punho_cotovelo', 'quadril', 'tornozelo', 'pescoco', 'pressao_alta'],
          limitationsNote: 'x'.repeat(280),
          food: ['vegetariano', 'sem_lactose', 'sem_gluten', 'outro'],
          foodNote: 'x'.repeat(140),
        }),
      ),
    )
    await assertSucceeds(setDoc(ref, intakeData({ limitations: [], limitationsNote: null, targetWeightKg: null, food: [], foodNote: null, daysPerWeek: 2, sessionMin: 90 })))
  })

  test('só o documento main; ninguém apaga; subcoleção dentro da ficha é negada', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(intakeRef(db, ANA, 'rascunho'), intakeData()))
    await assertFails(deleteDoc(intakeRef(db)))
    await assertFails(deleteDoc(intakeRef(personal(env, JOAO))))
    await assertFails(setDoc(doc(db, 'users', ANA, 'intake', 'main', 'anexos', 'x'), { url: 'x' }))
  })

  test('a regra genérica dos dados do aluno não abre a ficha', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(intakeRef(db), { qualquer: 'coisa' }))
    await assertFails(setDoc(intakeRef(db, ANA, 'livre'), { qualquer: 'coisa' }))
    await assertFails(setDoc(intakeRef(personal(env, JOAO)), { goal: 'forca' }))
  })
})

describe('intake/main: personal e outros', () => {
  test('personal com vínculo ativo lê a ficha do aluno e não escreve', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(getDoc(intakeRef(db)))
    await assertFails(setDoc(intakeRef(db), intakeData({ goal: 'forca' })))
    await assertFails(updateDoc(intakeRef(db), { daysPerWeek: 3, updatedAt: serverTimestamp() }))
  })

  test('personal pausado, sem vínculo, outro aluno e anônimo não leem nem escrevem', async () => {
    await assertFails(getDoc(intakeRef(personal(env, PAULA))))
    await assertFails(getDoc(intakeRef(aluno(env, BETO))))
    await assertFails(setDoc(intakeRef(aluno(env, BETO)), intakeData()))
    await assertFails(getDocs(collection(aluno(env, BETO), 'users', ANA, 'intake')))
    await assertFails(getDoc(intakeRef(env.unauthenticatedContext().firestore())))
    await pauseJoaoAndAna()
    await assertFails(getDoc(intakeRef(personal(env, JOAO))))
  })
})
