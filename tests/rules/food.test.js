import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import {
  ANA,
  BETO,
  JOAO,
  PAULA,
  TODAY,
  YESTERDAY,
  aluno,
  bodyStatsData,
  createEnv,
  foodData,
  foodDayData,
  foodItem,
  goalSnapshot,
  mealData,
  nutritionProfileData,
  personal,
  seed,
  seedFood,
  weightData,
} from './setup.js'

let env

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await seedFood(env)
})

afterAll(async () => {
  await env?.cleanup()
})

const dayRef = (db, owner, date) => doc(db, 'users', owner, 'foodDays', date)
const foodRef = (db, owner, id) => doc(db, 'users', owner, 'foods', id)
const mealRef = (db, owner, id) => doc(db, 'users', owner, 'meals', id)
const weightRef = (db, owner, date) => doc(db, 'users', owner, 'weights', date)
const bodyRef = (db, owner) => doc(db, 'users', owner, 'stats', 'body')
const profileRef = (db, owner) => doc(db, 'users', owner, 'nutrition', 'profile')

// Lançar como o app: merge com arrayUnion nos itens e increment nos totais e na água (offline soma certo).
function addItems(db, owner, date, items, { waterMl = 0, goal = goalSnapshot() } = {}) {
  const sum = (key) => items.reduce((total, item) => total + item[key], 0)
  const data = {
    date,
    items: arrayUnion(...items),
    waterMl: increment(waterMl),
    totals: {
      kcal: increment(sum('kcal')),
      proteinG: increment(sum('proteinG')),
      carbsG: increment(sum('carbsG')),
      fatG: increment(sum('fatG')),
      fiberG: increment(sum('fiberG')),
    },
    updatedAt: serverTimestamp(),
  }
  if (goal) data.goalSnapshot = goal
  return setDoc(dayRef(db, owner, date), data, { merge: true })
}

const water = (db, owner, date, ml) => addItems(db, owner, date, [], { waterMl: ml, goal: null })

// JF-07 passo 4: dia v1 só existe como legado (gravado antes da migração); o cliente não cria mais.
// Os testes de formato v1 abaixo partem de um dia legado vazio e seguem cobrindo as edições.
async function legacyDay(owner, date) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(dayRef(ctx.firestore(), owner, date), foodDayData(date, { items: [], totals: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }, waterMl: 0 }))
  })
}

async function pauseJoaoAndAna() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'coachLinks', `${JOAO}_${ANA}`), { status: 'paused' })
  })
}

describe('foodDays: dono', () => {
  test('lança como o app: o primeiro item cria o dia e os seguintes somam nos totais', async () => {
    const db = aluno(env, ANA)
    await assertFails(addItems(db, ANA, TODAY, [foodItem()]))
    await legacyDay(ANA, TODAY)
    await assertSucceeds(addItems(db, ANA, TODAY, [foodItem()]))
    await assertSucceeds(addItems(db, ANA, TODAY, [foodItem({ id: 'it2', slot: 'almoco', kcal: 130, proteinG: 2.5, carbsG: 28, fatG: 0.3, fiberG: 0.4 })]))
    const snap = await getDoc(dayRef(db, ANA, TODAY))
    expect(snap.data().items).toHaveLength(2)
    expect(snap.data().totals.kcal).toBe(278)
    expect(snap.data().waterMl).toBe(0)
  })

  test('água: soma e tira 250 ml; não fica negativa nem passa de 10 litros', async () => {
    const db = aluno(env, ANA)
    await legacyDay(ANA, TODAY)
    await assertSucceeds(water(db, ANA, TODAY, 250))
    await assertSucceeds(water(db, ANA, TODAY, -250))
    await assertFails(water(db, ANA, TODAY, -250))
    await assertFails(water(db, ANA, YESTERDAY, 10000))
    expect((await getDoc(dayRef(db, ANA, TODAY))).data().waterMl).toBe(0)
  })

  test('editar e remover como o app: deltas (arrayRemove/arrayUnion + increment) num batch', async () => {
    const db = aluno(env, ANA)
    const item = foodItem()
    const edited = foodItem({ qty: { servings: 3, grams: 150 }, kcal: 222, proteinG: 18.9, carbsG: 1.8, fatG: 15 })
    const delta = (entry, sign) => ({
      kcal: increment(sign * entry.kcal),
      proteinG: increment(sign * entry.proteinG),
      carbsG: increment(sign * entry.carbsG),
      fatG: increment(sign * entry.fatG),
      fiberG: increment(sign * entry.fiberG),
    })
    const write = (items, totals) => ({ date: YESTERDAY, items, waterMl: increment(0), totals, updatedAt: serverTimestamp() })
    const batch = writeBatch(db)
    batch.set(dayRef(db, ANA, YESTERDAY), write(arrayRemove(item), delta(item, -1)), { merge: true })
    batch.set(dayRef(db, ANA, YESTERDAY), write(arrayUnion(edited), delta(edited, 1)), { merge: true })
    await assertSucceeds(batch.commit())
    const after = (await getDoc(dayRef(db, ANA, YESTERDAY))).data()
    expect(after.items).toEqual([edited])
    expect(Math.round(after.totals.kcal)).toBe(222)
    // Remover deixa resto de ponto flutuante (0,1 + 0,7 − 0,1 − 0,7 < 0): aceito até −1.
    await assertSucceeds(setDoc(dayRef(db, ANA, YESTERDAY), write(arrayRemove(edited), delta(edited, -1)), { merge: true }))
    await assertSucceeds(setDoc(dayRef(db, ANA, YESTERDAY), { totals: { kcal: 0, proteinG: -2e-16, carbsG: 0, fatG: 0, fiberG: 0 }, updatedAt: serverTimestamp() }, { merge: true }))
    await assertFails(setDoc(dayRef(db, ANA, YESTERDAY), { totals: { kcal: -50, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }, updatedAt: serverTimestamp() }, { merge: true }))
    expect((await getDoc(dayRef(db, ANA, YESTERDAY))).data().items).toEqual([])
  })

  test('chaves fechadas, date igual ao id, id YYYY-MM-DD e updatedAt do servidor', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { xp: 10 })))
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(YESTERDAY)))
    await assertFails(setDoc(dayRef(db, ANA, 'hoje'), foodDayData('hoje')))
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { updatedAt: Timestamp.now() })))
    const missing = foodDayData(TODAY)
    delete missing.totals
    await assertFails(setDoc(dayRef(db, ANA, TODAY), missing))
  })

  test('até 120 itens; totais e meta do dia com chaves fechadas e números ≥ 0', async () => {
    const db = aluno(env, ANA)
    const many = (n) => Array.from({ length: n }, (_, i) => foodItem({ id: `it${i}` }))
    await legacyDay(ANA, TODAY)
    await assertSucceeds(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { items: many(120) })))
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { items: many(121) })))
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { items: { a: foodItem() } })))
    const totals = foodDayData(TODAY).totals
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { totals: { ...totals, sodioMg: 10 } })))
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { totals: { ...totals, kcal: -5 } })))
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { totals: { ...totals, proteinG: '12' } })))
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { goalSnapshot: goalSnapshot({ xp: 1 }) })))
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { goalSnapshot: goalSnapshot({ kcal: 'muito' }) })))
    await assertFails(setDoc(dayRef(db, ANA, TODAY), foodDayData(TODAY, { waterMl: '500' })))
  })

  test('consultas do app sem índice composto: faixa da semana e últimos dias', async () => {
    const days = collection(aluno(env, ANA), 'users', ANA, 'foodDays')
    await assertSucceeds(getDocs(query(days, where('date', '>=', '2026-10-05'), where('date', '<=', TODAY))))
    await assertSucceeds(getDocs(query(days, orderBy('date', 'desc'), limit(7))))
  })

  test('dono apaga o dia; subcoleção dentro do dia é negada', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(doc(db, 'users', ANA, 'foodDays', YESTERDAY, 'itens', 'x'), { kcal: 1 }))
    await assertSucceeds(deleteDoc(dayRef(db, ANA, YESTERDAY)))
  })
})

describe('foodDays: personal e outros', () => {
  test('personal com vínculo ativo lê o dia do aluno e não escreve', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(getDoc(dayRef(db, ANA, YESTERDAY)))
    await assertSucceeds(getDocs(query(collection(db, 'users', ANA, 'foodDays'), where('date', '>=', '2026-10-01'))))
    await assertFails(addItems(db, ANA, TODAY, [foodItem()]))
    await assertFails(water(db, ANA, YESTERDAY, 250))
    await assertFails(deleteDoc(dayRef(db, ANA, YESTERDAY)))
  })

  test('personal pausado, sem vínculo, outro aluno e anônimo não leem nem escrevem', async () => {
    await assertFails(getDoc(dayRef(personal(env, PAULA), ANA, YESTERDAY)))
    await assertFails(getDoc(dayRef(aluno(env, BETO), ANA, YESTERDAY)))
    await assertFails(addItems(aluno(env, BETO), ANA, TODAY, [foodItem()]))
    await assertFails(getDoc(dayRef(env.unauthenticatedContext().firestore(), ANA, YESTERDAY)))
    await pauseJoaoAndAna()
    await assertFails(getDoc(dayRef(personal(env, JOAO), ANA, YESTERDAY)))
  })
})

describe('foods: alimentos próprios e do Open Food Facts', () => {
  test('dono cria alimento próprio e do código de barras; personal ativo lê e não escreve', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(setDoc(foodRef(db, ANA, 'f2'), foodData({ name: 'Cuscuz da mãe', favorite: true })))
    await assertSucceeds(
      setDoc(
        foodRef(db, ANA, 'bc-7894900011517'),
        foodData({ name: 'Refrigerante Coca-Cola 2Lt', brand: 'Coca-Cola', servingLabel: '200 ml', servingGrams: 200, kcal: 85, proteinG: 0, carbsG: 21, fatG: 0, fiberG: 0, barcode: '7894900011517', source: 'off' }),
      ),
    )
    await assertSucceeds(setDoc(foodRef(db, ANA, 'seed_ovo_inteiro'), foodData({ name: 'Ovo de galinha inteiro', favorite: true, source: 'catalogo' })))
    await assertSucceeds(getDocs(collection(db, 'users', ANA, 'foods')))
    await assertSucceeds(getDoc(foodRef(personal(env, JOAO), ANA, 'f1')))
    await assertFails(setDoc(foodRef(personal(env, JOAO), ANA, 'f3'), foodData()))
    await assertFails(getDoc(foodRef(aluno(env, BETO), ANA, 'f1')))
    await assertSucceeds(deleteDoc(foodRef(db, ANA, 'f1')))
  })

  test('formato: origem, código só com dígitos, nome até 80, números em faixa e chaves fechadas', async () => {
    const ref = foodRef(aluno(env, ANA), ANA, 'f9')
    for (const bad of [
      { source: 'praxis' },
      { barcode: '789-123' },
      { barcode: '1234567' },
      { name: '' },
      { name: 'x'.repeat(81) },
      { kcal: -5 },
      { kcal: 20000 },
      { proteinG: '3' },
      { servingGrams: 0 },
      { servingLabel: '' },
      { favorite: 'sim' },
      { imagem: 'https://x/y.png' },
    ]) {
      await assertFails(setDoc(ref, foodData(bad)))
    }
    const missing = foodData()
    delete missing.fiberG
    await assertFails(setDoc(ref, missing))
    await assertSucceeds(setDoc(ref, foodData({ servingGrams: null, brand: 'Padaria Real' })))
  })

  test('editar mantém createdAt; datas vêm do servidor', async () => {
    const ref = foodRef(aluno(env, ANA), ANA, 'f1')
    await assertSucceeds(updateDoc(ref, { favorite: true, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { kcal: 140, updatedAt: Timestamp.now() }))
    await assertFails(setDoc(foodRef(aluno(env, ANA), ANA, 'f8'), foodData({ createdAt: Timestamp.now() })))
  })
})

describe('meals: refeições salvas', () => {
  test('dono cria, edita e apaga; personal ativo lê e não escreve', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(setDoc(mealRef(db, ANA, 'm2'), mealData({ name: 'Almoço de sempre', slot: 'almoco' })))
    await assertSucceeds(updateDoc(mealRef(db, ANA, 'm1'), { name: 'Café de treino', updatedAt: serverTimestamp() }))
    await assertSucceeds(getDoc(mealRef(personal(env, JOAO), ANA, 'm1')))
    await assertFails(setDoc(mealRef(personal(env, JOAO), ANA, 'm3'), mealData()))
    await assertFails(getDoc(mealRef(aluno(env, BETO), ANA, 'm1')))
    await assertSucceeds(deleteDoc(mealRef(db, ANA, 'm1')))
  })

  test('de 1 a 40 itens, nome de 1 a 60, refeição da lista e chaves fechadas', async () => {
    const ref = mealRef(aluno(env, ANA), ANA, 'm9')
    const many = (n) => Array.from({ length: n }, (_, i) => foodItem({ id: `it${i}` }))
    await assertSucceeds(setDoc(ref, mealData({ items: many(40) })))
    await assertFails(setDoc(ref, mealData({ items: many(41) })))
    await assertFails(setDoc(ref, mealData({ items: [] })))
    await assertFails(setDoc(ref, mealData({ name: '' })))
    await assertFails(setDoc(ref, mealData({ name: 'x'.repeat(61) })))
    await assertFails(setDoc(ref, mealData({ slot: 'brunch' })))
    await assertFails(setDoc(ref, mealData({ publica: true })))
    await assertFails(setDoc(ref, mealData({ totals: { kcal: 1 } })))
  })
})

describe('weights e stats/body', () => {
  const batchFor = (db, date, weightKg) => {
    const batch = writeBatch(db)
    batch.set(weightRef(db, ANA, date), weightData(date, { weightKg }))
    batch.set(bodyRef(db, ANA), bodyStatsData({ last: { date, weightKg } }))
    return batch.commit()
  }

  test('peso e stats/body no mesmo batch: dono grava; personal ativo lê e não grava', async () => {
    await assertFails(batchFor(personal(env, JOAO), '2026-10-16', 82))
    await assertSucceeds(batchFor(aluno(env, ANA), '2026-10-16', 82))
    await assertSucceeds(getDoc(weightRef(personal(env, JOAO), ANA, TODAY)))
    await assertSucceeds(getDoc(bodyRef(personal(env, JOAO), ANA)))
    await assertFails(getDoc(bodyRef(aluno(env, BETO), ANA)))
    await assertFails(getDoc(weightRef(personal(env, PAULA), ANA, TODAY)))
    await assertSucceeds(deleteDoc(weightRef(aluno(env, ANA), ANA, TODAY)))
  })

  test('peso: date igual ao id, de 20 a 400 kg, nota até 140, chaves fechadas', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(setDoc(weightRef(db, ANA, '2026-10-16'), weightData('2026-10-16', { note: 'em jejum' })))
    await assertFails(setDoc(weightRef(db, ANA, '2026-10-16'), weightData('2026-10-17')))
    await assertFails(setDoc(weightRef(db, ANA, 'hoje'), weightData('hoje')))
    await assertFails(setDoc(weightRef(db, ANA, '2026-10-16'), weightData('2026-10-16', { weightKg: 19 })))
    await assertFails(setDoc(weightRef(db, ANA, '2026-10-16'), weightData('2026-10-16', { weightKg: '82' })))
    await assertFails(setDoc(weightRef(db, ANA, '2026-10-16'), weightData('2026-10-16', { note: 'x'.repeat(141) })))
    await assertFails(setDoc(weightRef(db, ANA, '2026-10-16'), weightData('2026-10-16', { gordura: 18 })))
    await assertFails(setDoc(weightRef(db, ANA, '2026-10-16'), weightData('2026-10-16', { updatedAt: Timestamp.now() })))
  })

  test('stats/body: chaves fechadas, recent até 90, last e first fechados; só training e body', async () => {
    const db = aluno(env, ANA)
    const recent = (n) => Array.from({ length: n }, (_, i) => ({ date: `2026-07-${String((i % 28) + 1).padStart(2, '0')}`, weightKg: 80 }))
    await assertSucceeds(setDoc(bodyRef(db, ANA), bodyStatsData({ recent: recent(90) })))
    await assertFails(setDoc(bodyRef(db, ANA), bodyStatsData({ recent: recent(91) })))
    await assertFails(setDoc(bodyRef(db, ANA), bodyStatsData({ imc: 24 })))
    await assertFails(setDoc(bodyRef(db, ANA), bodyStatsData({ last: { date: TODAY, weightKg: 82, hack: 1 } })))
    await assertFails(setDoc(bodyRef(db, ANA), bodyStatsData({ weeklyRateKg: '−0,4' })))
    await assertFails(setDoc(doc(db, 'users', ANA, 'stats', 'medidas'), bodyStatsData()))
    await assertSucceeds(setDoc(bodyRef(db, ANA), bodyStatsData({ last: null, first: null, recent: [], trendKg: null, weeklyRateKg: null })))
    await assertFails(deleteDoc(bodyRef(db, ANA)))
  })
})

describe('nutrition/profile: metas', () => {
  test('dono define a própria meta', async () => {
    const db = aluno(env, ANA)
    await assertSucceeds(setDoc(profileRef(db, ANA), nutritionProfileData(ANA, { goal: 'manter', targetKcal: 2000 })))
    await assertSucceeds(getDoc(profileRef(db, ANA)))
  })

  test('personal ativo define a meta do aluno; pausado, sem vínculo e outro aluno não', async () => {
    await assertSucceeds(setDoc(profileRef(personal(env, JOAO), ANA), nutritionProfileData(JOAO, { targetKcal: 1700 })))
    await assertSucceeds(getDoc(profileRef(personal(env, JOAO), ANA)))
    await assertFails(setDoc(profileRef(personal(env, PAULA), ANA), nutritionProfileData(PAULA)))
    await assertFails(getDoc(profileRef(personal(env, PAULA), ANA)))
    await assertFails(setDoc(profileRef(aluno(env, BETO), ANA), nutritionProfileData(BETO)))
    await pauseJoaoAndAna()
    await assertFails(setDoc(profileRef(personal(env, JOAO), ANA), nutritionProfileData(JOAO)))
    await assertFails(getDoc(profileRef(personal(env, JOAO), ANA)))
  })

  test('quem definiu é quem grava: setBy e setByName do próprio perfil', async () => {
    // Nome certo, uid de outra pessoa: "Meta definida por" não pode ser forjado.
    await assertFails(setDoc(profileRef(aluno(env, ANA), ANA), nutritionProfileData(JOAO, { setByName: ANA })))
    await assertFails(setDoc(profileRef(personal(env, JOAO), ANA), nutritionProfileData(ANA, { setByName: JOAO })))
    await assertFails(setDoc(profileRef(aluno(env, ANA), ANA), nutritionProfileData(JOAO)))
    await assertFails(setDoc(profileRef(aluno(env, ANA), ANA), nutritionProfileData(ANA, { setByName: 'Nutricionista' })))
    await assertFails(setDoc(profileRef(personal(env, JOAO), ANA), nutritionProfileData(ANA)))
  })

  test('chaves fechadas, números em faixa, objetivo da lista; só o documento profile; ninguém apaga', async () => {
    const ref = profileRef(aluno(env, ANA), ANA)
    for (const bad of [
      { goal: 'secar' },
      { activity: 'maratona' },
      { sex: 'x' },
      { targetKcal: 500 },
      { targetKcal: 9000 },
      { targetProteinG: -1 },
      { targetWaterMl: 20000 },
      { targetWeightKg: 10 },
      { heightCm: 300 },
      { birthYear: 1800 },
      { birthYear: 1995.5 },
      { targetKcal: '1800' },
      { imc: 22 },
      { updatedAt: Timestamp.now() },
    ]) {
      await assertFails(setDoc(ref, nutritionProfileData(ANA, bad)))
    }
    const missing = nutritionProfileData(ANA)
    delete missing.targetWaterMl
    await assertFails(setDoc(ref, missing))
    await assertSucceeds(setDoc(ref, nutritionProfileData(ANA, { sex: null, birthYear: null, heightCm: null, activity: null, targetWeightKg: null })))
    await assertFails(setDoc(doc(aluno(env, ANA), 'users', ANA, 'nutrition', 'outro'), nutritionProfileData(ANA)))
    await assertFails(deleteDoc(ref))
    await assertFails(deleteDoc(profileRef(personal(env, JOAO), ANA)))
  })
})

describe('regra genérica', () => {
  test('não abre foodDays, foods, meals, weights e nutrition (cada uma tem regra própria)', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(dayRef(db, ANA, TODAY), { qualquer: 'coisa' }))
    await assertFails(setDoc(foodRef(db, ANA, 'livre'), { qualquer: 'coisa' }))
    await assertFails(setDoc(mealRef(db, ANA, 'livre'), { qualquer: 'coisa' }))
    await assertFails(setDoc(weightRef(db, ANA, TODAY), { qualquer: 'coisa' }))
    await assertFails(setDoc(profileRef(db, ANA), { qualquer: 'coisa' }))
    await assertFails(setDoc(profileRef(personal(env, JOAO), ANA), { kcal: 2200 }))
    await assertFails(setDoc(doc(db, 'users', ANA, 'weights', TODAY, 'fotos', 'x'), { url: 'x' }))
  })
})
