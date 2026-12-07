import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { ANA, BETO, JOAO, PAULA, aluno, createEnv, foodDayData, foodItem, newProgram, newSession, personal, seed, sessionExercise } from './setup.js'
import { splitProgram, splitSession, splitFoodDay } from '../../src/lib/jf07-v2.js'

let env
beforeAll(async () => { env = await createEnv() })
beforeEach(async () => { await env.clearFirestore(); await seed(env) })
afterAll(async () => { await env?.cleanup() })

const path = (db, ...parts) => doc(db, 'users', ANA, ...parts)

test('escritas v2 do app com contagens são aceitas em lote', async () => {
  const db = aluno(env, ANA)
  const program = splitProgram('users/ANA/programs/v2p', newProgram(ANA))
  const session = splitSession('users/ANA/sessions/v2s', newSession({ activeLock: true }))
  const food = splitFoodDay('users/ANA/foodDays/2026-10-16', foodDayData('2026-10-16'))
  for (const writes of [program, session, food]) {
    const batch = writeBatch(db)
    for (const write of writes) batch.set(doc(db, write.path.replace('users/ANA/', `users/${ANA}/`)), write.data)
    if (writes === session) batch.set(path(db, 'sessionLocks', 'active'), { sessionId: 'v2s' })
    await assertSucceeds(batch.commit())
  }
})

test('JF-07 passo 4: cliente não cria mais dia de comida v1 (nem com item sem forma válida)', async () => {
  const db = aluno(env, ANA)
  await assertFails(setDoc(path(db, 'foodDays', '2026-10-16'), foodDayData('2026-10-16', { items: [42] })))
  await assertFails(setDoc(path(db, 'foodDays', '2026-10-16'), foodDayData('2026-10-16')))
  expect((await getDoc(path(db, 'foodDays', '2026-10-16'))).exists()).toBe(false)
})

test('v2 aceita pai, dia e item de programa em lote atômico', async () => {
  const db = personal(env, JOAO)
  const program = newProgram(JOAO)
  const day = program.days[0]
  const item = day.items[0]
  const batch = writeBatch(db)
  batch.set(path(db, 'programs', 'v2p'), { ...program, days: [], schemaVersion: 2 })
  batch.set(path(db, 'programs', 'v2p', 'days', '00'), { ...day, items: [], schemaVersion: 2 })
  batch.set(path(db, 'programs', 'v2p', 'days', '00', 'items', '00'), item)
  await assertSucceeds(batch.commit())
})

test('v2 aceita sessão, exercício e série em lote com trava', async () => {
  const db = aluno(env, ANA)
  const exercise = sessionExercise()
  const batch = writeBatch(db)
  batch.set(path(db, 'sessions', 'v2s'), newSession({ exercises: [], schemaVersion: 2, activeLock: true }))
  batch.set(path(db, 'sessionLocks', 'active'), { sessionId: 'v2s' })
  batch.set(path(db, 'sessions', 'v2s', 'exercises', '00'), { ...exercise, sets: [], schemaVersion: 2 })
  batch.set(path(db, 'sessions', 'v2s', 'exercises', '00', 'sets', '00'), exercise.sets[0])
  await assertSucceeds(batch.commit())
})

test('v2 aceita filhos da sessão antes do pai e recusa órfãos de outra conta', async () => {
  const db = aluno(env, ANA)
  const other = aluno(env, BETO)
  const exercise = sessionExercise()
  const child = path(db, 'sessions', 'queued', 'exercises', '00')
  const set = path(db, 'sessions', 'queued', 'exercises', '00', 'sets', '00')
  await assertFails(setDoc(doc(other, child.path), { ...exercise, sets: [], schemaVersion: 2, setCount: 1 }))
  await assertFails(setDoc(child, { ...exercise, sets: [], schemaVersion: 2, setCount: -1 }))
  await assertFails(setDoc(set, { type: 'work', done: false, reps: -1 }))
  await assertSucceeds(setDoc(child, { ...exercise, sets: [], schemaVersion: 2, setCount: 1 }))
  await assertSucceeds(setDoc(set, exercise.sets[0]))
  const final = writeBatch(db)
  final.set(path(db, 'sessions', 'queued'), newSession({ exercises: [], exerciseCount: 1, schemaVersion: 2, activeLock: true }))
  final.set(path(db, 'sessionLocks', 'active'), { sessionId: 'queued' })
  await assertSucceeds(final.commit())
  expect((await getDoc(path(db, 'sessions', 'queued'))).data().status).toBe('active')
})

test('v2 aceita dia alimentar e item no mesmo lote', async () => {
  const db = aluno(env, ANA)
  const batch = writeBatch(db)
  batch.set(path(db, 'foodDays', '2026-10-16'), foodDayData('2026-10-16', { items: [], schemaVersion: 2 }))
  batch.set(path(db, 'foodDays', '2026-10-16', 'items', '000'), foodItem())
  await assertSucceeds(batch.commit())
})

test('v2 não apaga itens v1 ao criar dia sem cópia local', async () => {
  const db = aluno(env, ANA)
  const ref = path(db, 'foodDays', '2026-10-16')
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users', ANA, 'foodDays', '2026-10-16'), foodDayData('2026-10-16'))
  })
  await assertFails(setDoc(ref, { date: '2026-10-16', items: [], itemOrder: ['it2'], schemaVersion: 2, updatedAt: serverTimestamp() }, { merge: true }))
})

test('v2 grava programa no limite de 14 dias e 30 itens por dia em lotes de até 400', async () => {
  const db = aluno(env, ANA)
  const ref = path(db, 'programs', 'large')
  const base = newProgram(ANA)
  const day = base.days[0]
  const item = day.items[0]
  const first = writeBatch(db)
  first.set(ref, { ...base, days: [], schemaVersion: 2 })
  for (let d = 0; d < 14; d++) first.set(path(db, 'programs', 'large', 'days', String(d).padStart(2, '0')), {
    ...day, id: `d${d}`, items: [], schemaVersion: 2,
  })
  await assertSucceeds(first.commit())
  for (let offset = 0; offset < 420; offset += 400) {
    const batch = writeBatch(db)
    for (let n = offset; n < Math.min(offset + 400, 420); n++) {
      const d = Math.floor(n / 30)
      const i = n % 30
      batch.set(path(db, 'programs', 'large', 'days', String(d).padStart(2, '0'), 'items', String(i).padStart(2, '0')), { ...item, id: `i${i}` })
    }
    await assertSucceeds(batch.commit())
  }
  expect((await getDoc(ref)).data().schemaVersion).toBe(2)
}, 120000)

test('v2 grava sessão de 40 exercícios e 20 séries por exercício em lotes de até 400', async () => {
  const db = aluno(env, ANA)
  const exercise = sessionExercise()
  const first = writeBatch(db)
  first.set(path(db, 'sessions', 'large'), newSession({ exercises: [], schemaVersion: 2, activeLock: true }))
  first.set(path(db, 'sessionLocks', 'active'), { sessionId: 'large' })
  for (let e = 0; e < 40; e++) first.set(path(db, 'sessions', 'large', 'exercises', String(e).padStart(2, '0')), {
    ...exercise, itemId: `i${e}`, sets: [], schemaVersion: 2,
  })
  await assertSucceeds(first.commit())
  for (let offset = 0; offset < 800; offset += 400) {
    const batch = writeBatch(db)
    for (let n = offset; n < offset + 400; n++) {
      const e = Math.floor(n / 20)
      const s = n % 20
      batch.set(path(db, 'sessions', 'large', 'exercises', String(e).padStart(2, '0'), 'sets', String(s).padStart(2, '0')), exercise.sets[0])
    }
    await assertSucceeds(batch.commit())
  }
  expect((await getDoc(path(db, 'sessions', 'large'))).data().schemaVersion).toBe(2)
}, 120000)

test('v2 grava dia alimentar de 120 itens em um lote', async () => {
  const db = aluno(env, ANA)
  const batch = writeBatch(db)
  batch.set(path(db, 'foodDays', '2026-10-16'), foodDayData('2026-10-16', { items: [], schemaVersion: 2 }))
  for (let i = 0; i < 120; i++) batch.set(path(db, 'foodDays', '2026-10-16', 'items', String(i).padStart(3, '0')), foodItem({ id: `it${i}` }))
  await assertSucceeds(batch.commit())
  expect((await getDoc(path(db, 'foodDays', '2026-10-16'))).data().schemaVersion).toBe(2)
}, 120000)

test('v2 recusa valor primitivo no item de cada agregado', async () => {
  const db = aluno(env, ANA)
  await env.withSecurityRulesDisabled(async (ctx) => {
    const admin = ctx.firestore()
    await setDoc(path(admin, 'programs', 'v2p'), { ...newProgram(ANA), days: [], schemaVersion: 2 })
    await setDoc(path(admin, 'programs', 'v2p', 'days', '00'), { id: 'd1', name: 'Treino A', focus: '', items: [], schemaVersion: 2 })
    await setDoc(path(admin, 'sessions', 'v2s'), { ...newSession(), exercises: [], schemaVersion: 2 })
    await setDoc(path(admin, 'sessions', 'v2s', 'exercises', '00'), { itemId: 'i1', exerciseId: 'ex1', ex: {}, target: {}, schemaVersion: 2 })
    await setDoc(path(admin, 'foodDays', '2026-10-16'), { ...foodDayData('2026-10-16'), items: [], schemaVersion: 2 })
  })
  await assertFails(setDoc(path(db, 'programs', 'v2p', 'days', '00', 'items', '00'), { value: 42 }))
  await assertFails(setDoc(path(db, 'sessions', 'v2s', 'exercises', '00', 'sets', '00'), { value: 42 }))
  await assertFails(setDoc(path(db, 'foodDays', '2026-10-16', 'items', '000'), { value: 42 }))
})

test('v2 recusa os três arrays RED no documento pai', async () => {
  const db = aluno(env, ANA)
  await assertFails(setDoc(path(db, 'programs', 'bad'), newProgram(ANA, { days: [42], schemaVersion: 2 })))
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(path(ctx.firestore(), 'sessions', 'bad'), newSession({ exercises: [], schemaVersion: 2 }))
  })
  await assertFails(updateDoc(path(db, 'sessions', 'bad'), { exercises: [42], updatedAt: serverTimestamp() }))
  await assertFails(setDoc(path(db, 'foodDays', '2026-10-16'), foodDayData('2026-10-16', { items: [42], schemaVersion: 2 })))
})

test('v2 recusa quantidade negativa e número negativo em série', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(path(db, 'foodDays', '2026-10-16'), foodDayData('2026-10-16', { items: [], schemaVersion: 2 }))
    await setDoc(path(db, 'sessions', 'v2s'), newSession({ exercises: [], schemaVersion: 2 }))
    await setDoc(path(db, 'sessions', 'v2s', 'exercises', '00'), { ...sessionExercise(), sets: [], schemaVersion: 2 })
  })
  const db = aluno(env, ANA)
  await assertFails(setDoc(path(db, 'foodDays', '2026-10-16', 'items', '000'), foodItem({ qty: { servings: -1 } })))
  await assertFails(setDoc(path(db, 'sessions', 'v2s', 'exercises', '00', 'sets', '00'), { type: 'work', done: true, weightKg: -1 }))
})

test('v2 protege filhos entre contas e permite leitura ao personal vinculado', async () => {
  const parent = path(aluno(env, ANA), 'foodDays', '2026-10-16')
  const child = path(aluno(env, ANA), 'foodDays', '2026-10-16', 'items', '000')
  await assertSucceeds(setDoc(parent, foodDayData('2026-10-16', { items: [], schemaVersion: 2 })))
  await assertSucceeds(setDoc(child, foodItem()))
  await assertSucceeds(getDoc(path(personal(env, JOAO), 'foodDays', '2026-10-16', 'items', '000')))
  await assertFails(getDoc(path(personal(env, PAULA), 'foodDays', '2026-10-16', 'items', '000')))
  await assertFails(getDoc(path(aluno(env, BETO), 'foodDays', '2026-10-16', 'items', '000')))
  await assertFails(setDoc(path(aluno(env, BETO), 'foodDays', '2026-10-16', 'items', '001'), foodItem({ id: 'it2' })))
})

test('v2 recusa link de vídeo fora dos domínios aceitos no item', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(path(db, 'programs', 'v2p'), { ...newProgram(ANA), days: [], schemaVersion: 2 })
    await setDoc(path(db, 'programs', 'v2p', 'days', '00'), { id: 'd1', name: 'Treino A', focus: '', items: [], schemaVersion: 2 })
  })
  const item = newProgram(ANA).days[0].items[0]
  await assertFails(setDoc(path(aluno(env, ANA), 'programs', 'v2p', 'days', '00', 'items', '00'), {
    ...item, videoUrl: 'https://evil.example/video',
  }))
  await assertSucceeds(updateDoc(path(aluno(env, ANA), 'programs', 'v2p'), {
    videoUrls: ['https://youtu.be/abc123'], updatedAt: serverTimestamp(),
  }))
  await assertSucceeds(setDoc(path(aluno(env, ANA), 'programs', 'v2p', 'days', '00', 'items', '00'), {
    ...item, videoUrl: 'https://youtu.be/abc123',
  }))
})
