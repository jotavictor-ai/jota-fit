import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDocFromServer, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import {
  ANA, BETO, JOAO, PAULA, TODAY, YESTERDAY, aluno, createEnv, exerciseData, foodDayData, intakeData,
  newInvite, newProfile, nutritionProfileData, personal, seed, seedFood, seedIntake, seedReports, seedSkills,
  seedSupplements, seedTraining, skillProgressData, supplementDayData, trainingStatsData, weightData,
} from './setup.js'

const regras = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8')

test('cada coleção tem nome explícito, exceto a regra final que nega tudo', () => {
  const caminhos = [...regras.matchAll(/^\s*match\s+(\/\S+)\s+\{/gm)].map(([, caminho]) => caminho)
  expect(caminhos.filter((caminho) => caminho.startsWith('/{'))).toEqual(['/{document=**}'])
  expect(regras).toMatch(/match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false\s*;/)
})

describe('acesso às coleções do aluno', () => {
  let env
  const perfil = 'users/' + ANA
  const caminhos = [
    perfil, ...[
      'foodLogs/f1', 'goals/atual', 'programs/p1', 'exercises/e1', 'sessions/s1',
      'exerciseStats/barbell-bench-press', 'stats/training', 'stats/body', 'stats/reports',
      'stats/nutrition', 'stats/supplements', 'foodDays/' + YESTERDAY, 'foods/f1',
      'meals/m1', 'weights/' + TODAY, 'nutrition/profile', 'intake/main', 'supplements/s1',
      'supplementDays/' + YESTERDAY, 'skills/progress',
    ].map((caminho) => perfil + '/' + caminho),
  ]

  beforeAll(async () => {
    env = await createEnv()
    await env.clearFirestore()
    await seed(env)
    await seedTraining(env)
    await seedFood(env)
    await seedReports(env)
    await seedIntake(env)
    await seedSupplements(env)
    await seedSkills(env)
    await setDoc(doc(aluno(env, ANA), perfil, 'goals', 'atual'), { nome: 'Meta antiga' })
  })

  afterAll(async () => { await env?.cleanup() })

  test('o dono lê as coleções previstas e a regra de fechamento recusa uma coleção nova', async () => {
    const db = aluno(env, ANA)
    for (const caminho of caminhos) {
      const registro = await getDocFromServer(doc(db, caminho))
      expect(registro.exists(), caminho).toBe(true)
    }
    await assertFails(getDocFromServer(doc(db, perfil, 'rascunhos', 'novo')))
  })

  test('outro aluno e personal sem vínculo não leem os documentos de nenhuma coleção do aluno', async () => {
    for (const db of [aluno(env, BETO), personal(env, PAULA)]) {
      for (const caminho of caminhos) {
        await assertFails(getDocFromServer(doc(db, caminho)))
      }
    }
  })

  test('pausar e depois encerrar o vínculo retira o acesso às coleções no servidor', async () => {
    const db = personal(env, JOAO)
    const vinculo = 'coachLinks/' + JOAO + '_' + ANA
    for (const caminho of caminhos) {
      const leitura = getDocFromServer(doc(db, caminho))
      if (caminho === perfil + '/exercises/e1') await assertFails(leitura)
      else await assertSucceeds(leitura)
    }

    await assertSucceeds(updateDoc(doc(db, vinculo), { status: 'paused', updatedAt: serverTimestamp() }))
    for (const caminho of caminhos) await assertFails(getDocFromServer(doc(db, caminho)))

    await assertSucceeds(deleteDoc(doc(aluno(env, ANA), vinculo)))
    for (const caminho of caminhos) await assertFails(getDocFromServer(doc(db, caminho)))
  })

  test('datas e documentos de nome fixo rejeitam a criação com id da migração', async () => {
    const db = aluno(env, ANA)
    const id = 'praxis_teste'
    for (const [colecao, dados] of [
      ['foodDays', foodDayData(id)], ['weights', weightData(id)], ['supplementDays', supplementDayData(id)],
      ['stats', trainingStatsData()], ['nutrition', nutritionProfileData(ANA)], ['intake', intakeData()],
      ['skills', skillProgressData()],
    ]) {
      await assertFails(setDoc(doc(db, perfil, colecao, id), dados))
    }
  })

  test('o perfil aplica os limites de nome e foto na edição do dono', async () => {
    const ref = doc(aluno(env, BETO), 'users', BETO)
    await assertFails(updateDoc(ref, { name: 'a'.repeat(81), updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { photoURL: 'a'.repeat(2049), updatedAt: serverTimestamp() }))
  })

  test('o id de uma importação não substitui o UID do perfil nem o token do convite', async () => {
    const id = 'praxis_teste'
    await assertFails(setDoc(doc(aluno(env, ANA), 'users', id), newProfile(ANA)))
    await assertFails(setDoc(doc(personal(env, PAULA), 'invites', id), newInvite(PAULA)))
  })

  test('um exercício próprio aceita até vinte instruções', async () => {
    const ref = doc(aluno(env, ANA), perfil, 'exercises', 'instrucao')
    const steps = Array.from({ length: 20 }, (_, i) => 'Movimento ' + (i + 1))
    await assertSucceeds(setDoc(ref, exerciseData({ steps })))
    await assertFails(updateDoc(ref, { steps: [...steps, 'Encerrar'], updatedAt: serverTimestamp() }))
  })

  test('as coleções legadas também respeitam o limite de um MiB por documento do Firestore', async () => {
    const db = aluno(env, ANA)
    const dados = { observacao: 'a'.repeat(1024 * 1024) }
    for (const colecao of ['foodLogs', 'goals']) {
      const ref = doc(db, perfil, colecao, 'tamanho-de-teste')
      await expect(setDoc(ref, dados)).rejects.toMatchObject({ code: 'invalid-argument' })
    }
  })
})
