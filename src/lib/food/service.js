// Alimentação: lê o que precisa (servidor primeiro; sem rede, o cache), calcula com as funções puras
// e grava. A gravação fica na fila do aparelho quando não há internet: `commit` resolve quando sobe.
import { barcodeFoodId, fetchOffProduct, mapOffProduct } from './off'
import { applyWeight, needsOlderFirst, removeWeight } from './weight'
import { commitWeight, commitWeightRemoval, createFoodDoc, getBodyStatsFresh, getFood, getOldestWeights } from './store'

// Registrar ou corrigir o peso de um dia (peso + stats/body no mesmo batch).
// Sem rede e sem cópia do resumo neste aparelho: erro (recalcular do zero apagaria o histórico).
export async function registerWeight(uid, entry) {
  const stats = await getBodyStatsFresh(uid)
  const next = applyWeight(stats, entry)
  return { stats: next, commit: commitWeight(uid, entry, next) }
}

export async function removeWeightEntry(uid, date) {
  const stats = await getBodyStatsFresh(uid)
  let nextFirst = null
  if (needsOlderFirst(stats, date)) {
    const oldest = await getOldestWeights(uid, 2)
    nextFirst = oldest.find((item) => item.date !== date) ?? null
  }
  const next = removeWeight(stats, date, { nextFirst })
  return { stats: next, commit: commitWeightRemoval(uid, date, next) }
}

// Código de barras: o aparelho já conhece (1 leitura, sem rede) ou pergunta ao Open Food Facts e guarda.
// { status: 'cached' | 'found', food } | { status: 'incomplete', draft } | { status: 'not-found' | 'offline', code }
export async function lookupBarcode(uid, code, { fetchImpl } = {}) {
  const id = barcodeFoodId(code)
  const cached = await getFood(uid, id).catch(() => null)
  if (cached) return { status: 'cached', food: cached }
  let answer
  try {
    answer = await fetchOffProduct(code, fetchImpl ? { fetchImpl } : undefined)
  } catch {
    return { status: 'offline', code }
  }
  if (answer.status === 'not-found') return { status: 'not-found', code }
  const mapped = mapOffProduct(answer.product, code)
  if (!mapped.ok) return { status: 'incomplete', draft: mapped.draft }
  const food = { ...mapped.food, favorite: false }
  const commit = createFoodDoc(uid, id, food)
  commit.catch(() => {})
  return { status: 'found', food: { ...food, id }, commit }
}
