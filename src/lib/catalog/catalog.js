import { buildIndex } from './search.js'

// Catálogo estático (public/catalog), carregado na primeira vez que alguma tela precisa e
// guardado em memória. Fica no precache do service worker: abre sem internet.
export const CATALOG_URL = '/catalog/exercises.v1.json'

let pending = null

async function fetchCatalog(fetchImpl) {
  const response = await fetchImpl(CATALOG_URL)
  if (!response.ok) {
    const error = new Error(`Catálogo indisponível (${response.status})`)
    error.code = 'unavailable'
    throw error
  }
  const { items } = await response.json()
  return { items, byId: new Map(items.map((item) => [item.id, item])), index: buildIndex(items) }
}

export function loadCatalog(fetchImpl = globalThis.fetch.bind(globalThis)) {
  if (!pending) {
    pending = fetchCatalog(fetchImpl).catch((error) => {
      pending = null // tenta de novo na próxima vez
      throw error
    })
  }
  return pending
}
