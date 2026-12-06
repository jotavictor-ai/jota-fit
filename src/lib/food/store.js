// Alimentação no Firestore: users/{uid}/foodDays, foods, meals, weights, stats/body, stats/nutrition e
// nutrition/profile.
// Mostrar: o que o aparelho já tem, na hora; o servidor confere em segundo plano. Consultas: servidor
// com prazo de 2,5 s e o cache como reserva (src/lib/reads.js).
// Gravar: offline-first (o cache local já mostra; a fila sobe quando a internet voltar). O dia só muda por
// deltas (arrayUnion/arrayRemove + increment): duas gravações na fila, ou dois aparelhos, nunca se apagam.
// O resumo do dia em stats/nutrition (aderência) vai no mesmo batch, por merge só na chave do dia.
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { readCacheFirst, serverOrCache, unavailableError } from '@/lib/reads'
import { sanitizeItem } from './day'
import { sumTotals } from './totals'
import { readFoodDayV2 } from '@/lib/jf07-firestore'

const daysOf = (uid) => collection(db, 'users', uid, 'foodDays')
const dayRef = (uid, date) => doc(db, 'users', uid, 'foodDays', date)
const foodsOf = (uid) => collection(db, 'users', uid, 'foods')
const foodRef = (uid, id) => doc(db, 'users', uid, 'foods', id)
const mealsOf = (uid) => collection(db, 'users', uid, 'meals')
const mealRef = (uid, id) => doc(db, 'users', uid, 'meals', id)
const weightsOf = (uid) => collection(db, 'users', uid, 'weights')
const weightRef = (uid, date) => doc(db, 'users', uid, 'weights', date)
const bodyRef = (uid) => doc(db, 'users', uid, 'stats', 'body')
const nutritionRef = (uid) => doc(db, 'users', uid, 'stats', 'nutrition')
const profileRef = (uid) => doc(db, 'users', uid, 'nutrition', 'profile')

// Em memória: sem updatedAt/createdAt do servidor (Timestamp não serve para cache nem comparação).
function plain(snap) {
  if (!snap.exists()) return null
  const data = { ...snap.data() }
  delete data.updatedAt
  delete data.createdAt
  return { id: snap.id, ...data }
}

async function toDay(snap) {
  const data = plain(snap)
  if (!data) return null
  const full = data.schemaVersion === 2 ? await readFoodDayV2(snap.ref.path, data) : data
  return { date: snap.id, items: full.items ?? [], waterMl: full.waterMl ?? 0, totals: full.totals ?? sumTotals(full.items), goalSnapshot: full.goalSnapshot ?? null, schemaVersion: full.schemaVersion }
}

const queryServerOrCache = (target) =>
  serverOrCache(
    () => getDocs(target),
    () => getDocsFromCache(target),
  )

const docServerOrCache = (ref) =>
  serverOrCache(
    () => getDoc(ref),
    () => getDocFromCache(ref),
  )

async function listDocuments(target) {
  const snap = await queryServerOrCache(target)
  if (snap.empty && snap.metadata.fromCache) throw unavailableError()
  return snap.docs
}

// ---------- dia ----------

export async function getFoodDay(uid, date, onServer) {
  return toDay(await readCacheFirst(dayRef(uid, date), onServer && ((fresh) => { toDay(fresh).then(onServer).catch(() => {}) })))
}

// Dias com registro numa faixa (faixa de dias do topo): consulta simples por `date`, sem índice composto.
// `complete`: veio do servidor (dia ausente = sem registro). Só do cache, dia ausente = não se sabe.
export async function getFoodRange(uid, from, to) {
  const snap = await queryServerOrCache(query(daysOf(uid), where('date', '>=', from), where('date', '<=', to)))
  return { days: Object.fromEntries(await Promise.all(snap.docs.map(async (item) => [item.id, await toDay(item)]))), complete: !snap.metadata.fromCache }
}

// Últimos dias com registro (recentes): `orderBy date desc`, índice simples.
export async function getRecentDays(uid, count = 7) {
  const docs = await listDocuments(query(daysOf(uid), orderBy('date', 'desc'), limit(count)))
  return Promise.all(docs.map(toDay))
}

async function ensureDayV2(uid, date) {
  let cached
  try { cached = await getDocFromCache(dayRef(uid, date)) } catch { return }
  if (cached.exists() && cached.data().schemaVersion !== 2) throw new Error('O dia antigo precisa ser migrado antes de editar.')
}

function totalsDelta(items, sign = 1) {
  return Object.fromEntries(Object.entries(sumTotals(items)).map(([key, value]) => [key, increment(sign * value)]))
}

// Merge que cria o dia se ainda não existe e nunca sobrescreve o que já está lá.
function dayDelta(date, items, totals, { waterMl = 0, goal = null } = {}) {
  const data = { date, items, waterMl: increment(waterMl), totals, updatedAt: serverTimestamp() }
  if (goal) data.goalSnapshot = goal
  return data
}

// Resumo do dia em stats/nutrition (reports/nutrition.js: nutritionChange): só as chaves que mudam.
function writeNutrition(batch, uid, change) {
  if (!change) return
  const days = { ...change.set }
  for (const date of change.remove) days[date] = deleteField()
  batch.set(nutritionRef(uid), { days, updatedAt: serverTimestamp() }, { merge: true })
}

// Lançar itens e/ou água. `nutrition`: a mudança no resumo do dia (água não muda nada lá).
export async function addToDayDoc(uid, date, items, { waterMl = 0, goal = null, nutrition = null } = {}) {
  await ensureDayV2(uid, date)
  const clean = items.map(sanitizeItem)
  const batch = writeBatch(db)
  batch.set(dayRef(uid, date), { ...dayDelta(date, [], totalsDelta(clean), { waterMl, goal }), schemaVersion: 2, ...(clean.length && { itemOrder: arrayUnion(...clean.map((item) => item.id)) }) }, { merge: true })
  for (const item of clean) batch.set(doc(dayRef(uid, date), 'items', item.id), item)
  writeNutrition(batch, uid, nutrition)
  return batch.commit()
}

// Remover: o item exatamente como está gravado (arrayRemove compara o objeto inteiro) e os totais menos ele.
export async function removeFromDayDoc(uid, date, item, { goal = null, nutrition = null } = {}) {
  await ensureDayV2(uid, date)
  const batch = writeBatch(db)
  batch.set(dayRef(uid, date), { ...dayDelta(date, [], totalsDelta([item], -1), { goal }), schemaVersion: 2, itemOrder: arrayRemove(item.id) }, { merge: true })
  batch.delete(doc(dayRef(uid, date), 'items', item.id))
  writeNutrition(batch, uid, nutrition)
  return batch.commit()
}

// Editar (quantidade ou refeição): tira o antigo e põe o novo no mesmo batch.
export async function replaceInDayDoc(uid, date, before, after, { goal = null, nutrition = null } = {}) {
  await ensureDayV2(uid, date)
  const clean = sanitizeItem(after)
  const batch = writeBatch(db)
  batch.set(dayRef(uid, date), { ...dayDelta(date, [], totalsDelta([before], -1)), schemaVersion: 2,
    ...(before.id !== clean.id && { itemOrder: arrayRemove(before.id) }) }, { merge: true })
  batch.set(dayRef(uid, date), { ...dayDelta(date, [], totalsDelta([clean]), { goal }), schemaVersion: 2,
    ...(before.id !== clean.id && { itemOrder: arrayUnion(clean.id) }) }, { merge: true })
  if (before.id !== clean.id) batch.delete(doc(dayRef(uid, date), 'items', before.id))
  batch.set(doc(dayRef(uid, date), 'items', clean.id), clean)
  writeNutrition(batch, uid, nutrition)
  return batch.commit()
}

// ---------- aderência (stats/nutrition) ----------

const toNutrition = (snap) => {
  const data = plain(snap)
  return data ? { days: data.days ?? {} } : null
}

export async function getNutritionStats(uid, onServer) {
  return toNutrition(await readCacheFirst(nutritionRef(uid), onServer && ((fresh) => onServer(toNutrition(fresh)))))
}

// ---------- alimentos ----------

function toFood(snap) {
  const data = plain(snap)
  return data && { ...data, favorite: Boolean(data.favorite) }
}

export async function listFoods(uid) {
  const docs = await listDocuments(foodsOf(uid))
  return docs.map(toFood)
}

// Um alimento pelo id (cache do código de barras): com cópia no aparelho, nem vai à rede.
export async function getFood(uid, id) {
  try {
    const cached = await getDocFromCache(foodRef(uid, id))
    if (cached.exists()) return toFood(cached)
  } catch {
    // sem cópia: pergunta ao servidor
  }
  return toFood(await docServerOrCache(foodRef(uid, id)))
}

const FOOD_KEYS = ['name', 'brand', 'servingLabel', 'servingGrams', 'kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG', 'barcode', 'favorite', 'source']

function foodFields(food) {
  return Object.fromEntries(FOOD_KEYS.map((key) => [key, food[key] ?? (key === 'favorite' ? false : null)]))
}

export function createFoodDoc(uid, id, food) {
  return setDoc(foodRef(uid, id), { ...foodFields(food), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
}

export function updateFoodDoc(uid, id, patch) {
  return updateDoc(foodRef(uid, id), { ...patch, updatedAt: serverTimestamp() })
}

export function deleteFoodDoc(uid, id) {
  return deleteDoc(foodRef(uid, id))
}

export function newFoodId(uid) {
  return doc(foodsOf(uid)).id
}

// ---------- refeições salvas ----------

export async function listMeals(uid) {
  const docs = await listDocuments(mealsOf(uid))
  return docs.map(plain)
}

export function newMealId(uid) {
  return doc(mealsOf(uid)).id
}

export function createMealDoc(uid, id, meal) {
  return setDoc(mealRef(uid, id), { name: meal.name, slot: meal.slot, items: meal.items, totals: meal.totals, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
}

export function updateMealDoc(uid, id, meal) {
  return updateDoc(mealRef(uid, id), { name: meal.name, slot: meal.slot, items: meal.items, totals: meal.totals, updatedAt: serverTimestamp() })
}

export function deleteMealDoc(uid, id) {
  return deleteDoc(mealRef(uid, id))
}

// ---------- meta ----------

export async function getNutritionProfile(uid, onServer) {
  return plain(await readCacheFirst(profileRef(uid), onServer && ((fresh) => onServer(plain(fresh)))))
}

// Antes de gravar uma meta sugerida: o servidor primeiro (prazo curto), o cache sem rede. Assim a sugestão não
// desfaz a meta que o personal acabou de definir em outro aparelho.
export async function getNutritionProfileFresh(uid) {
  return plain(await docServerOrCache(profileRef(uid)))
}

export function saveNutritionProfileDoc(uid, profile) {
  return setDoc(profileRef(uid), { ...profile, updatedAt: serverTimestamp() })
}

// ---------- peso ----------

const toBody = (snap) => {
  const data = plain(snap)
  if (!data) return null
  delete data.id
  return data
}

export async function getBodyStats(uid, onServer) {
  return toBody(await readCacheFirst(bodyRef(uid), onServer && ((fresh) => onServer(toBody(fresh)))))
}

// Para gravar: servidor primeiro, cache sem rede; sem os dois, erro (nunca recalcula do zero).
export async function getBodyStatsFresh(uid) {
  return toBody(await docServerOrCache(bodyRef(uid)))
}

export async function getWeight(uid, date) {
  const data = plain(await readCacheFirst(weightRef(uid, date)))
  return data && { date: data.date, weightKg: data.weightKg, note: data.note ?? null }
}

// Os mais antigos (recalcular o "inicial" quando o resumo não tem todos): só o servidor vale.
export async function getOldestWeights(uid, count = 2) {
  const target = query(weightsOf(uid), orderBy('date', 'asc'), limit(count))
  const snap = await serverOrCache(
    () => getDocsFromServer(target),
    () => Promise.reject(unavailableError()),
    8000,
  )
  return snap.docs.map((item) => ({ date: item.data().date, weightKg: item.data().weightKg }))
}

// Peso + resumo no mesmo batch. `note: undefined` = observação desconhecida (sem rede): fica a que estava.
export function commitWeight(uid, entry, stats) {
  const batch = writeBatch(db)
  const weight = { date: entry.date, weightKg: entry.weightKg, updatedAt: serverTimestamp() }
  if (entry.note !== undefined) weight.note = entry.note || null
  batch.set(weightRef(uid, entry.date), weight, { merge: true })
  batch.set(bodyRef(uid), { ...stats, updatedAt: serverTimestamp() })
  return batch.commit()
}

export function commitWeightRemoval(uid, date, stats) {
  const batch = writeBatch(db)
  batch.delete(weightRef(uid, date))
  batch.set(bodyRef(uid), { ...stats, updatedAt: serverTimestamp() })
  return batch.commit()
}

