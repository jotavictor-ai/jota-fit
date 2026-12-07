// JF-07 passo 4: depois da migração, um app antigo (v1, em cache no aparelho) não rebaixa documento v2.
// Cada caso muda só o formato (volta o array, some o schemaVersion): sem a regra, a escrita passaria.
import { afterAll, beforeAll, beforeEach, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { deleteField, doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore'
import { ANA, aluno, createEnv, foodDayData, newProgram, newSession, seed } from './setup.js'
import { splitFoodDay, splitProgram, splitSession } from '../../src/lib/jf07-v2.js'

let env
beforeAll(async () => { env = await createEnv() })
beforeEach(async () => { await env.clearFirestore(); await seed(env) })
afterAll(async () => { await env?.cleanup() })

// Estado pós-backfill: tudo v2, gravado pelo admin (fora das regras), como o script de migração faz.
async function migrated(writes) {
  await env.withSecurityRulesDisabled(async (context) => {
    for (const write of writes) await setDoc(doc(context.firestore(), write.path), write.data)
  })
}

test('programa v2 não volta para v1 por escrita do app antigo; o app novo segue editando', async () => {
  const program = newProgram(ANA)
  await migrated(splitProgram(`users/${ANA}/programs/p2`, program))
  const ref = doc(aluno(env, ANA), 'users', ANA, 'programs', 'p2')
  await assertFails(updateDoc(ref, { days: program.days, schemaVersion: deleteField(), dayCount: deleteField(), updatedAt: serverTimestamp() }))
  await assertSucceeds(updateDoc(ref, { name: 'Novo nome', updatedAt: serverTimestamp() }))
})

test('sessão v2 não volta para v1; o app novo segue gravando', async () => {
  const session = newSession()
  await migrated(splitSession(`users/${ANA}/sessions/s2`, session))
  const ref = doc(aluno(env, ANA), 'users', ANA, 'sessions', 's2')
  await assertFails(updateDoc(ref, { exercises: session.exercises, schemaVersion: deleteField(), exerciseCount: deleteField(), updatedAt: serverTimestamp() }))
  await assertSucceeds(updateDoc(ref, { note: 'ok', updatedAt: serverTimestamp() }))
})

test('dia de comida mantém o formato: v2 não volta para v1 e o app novo grava água', async () => {
  const date = '2026-10-16'
  const day = foodDayData(date)
  await migrated(splitFoodDay(`users/${ANA}/foodDays/${date}`, day))
  const ref = doc(aluno(env, ANA), 'users', ANA, 'foodDays', date)
  await assertFails(updateDoc(ref, { items: day.items, schemaVersion: deleteField(), itemOrder: deleteField(), updatedAt: serverTimestamp() }))
  await assertSucceeds(updateDoc(ref, { waterMl: 500, updatedAt: serverTimestamp() }))
})
