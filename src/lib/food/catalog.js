// Catálogo base de alimentos (public/catalog/foods.v1.json, gerado por scripts/build-food-catalog.mjs),
// carregado na primeira vez que alguma tela precisa e guardado em memória. Fica no precache do
// service worker: busca e lançamento funcionam sem internet.
export const FOOD_CATALOG_URL = '/catalog/foods.v1.json'

let pending = null

async function fetchCatalog(fetchImpl) {
  const response = await fetchImpl(FOOD_CATALOG_URL)
  if (!response.ok) {
    const error = new Error(`Catálogo de alimentos indisponível (${response.status})`)
    error.code = 'unavailable'
    throw error
  }
  const { items } = await response.json()
  return items
}

export function loadFoodCatalog(fetchImpl = globalThis.fetch.bind(globalThis)) {
  if (!pending) {
    pending = fetchCatalog(fetchImpl).catch((error) => {
      pending = null // tenta de novo na próxima vez
      throw error
    })
  }
  return pending
}
