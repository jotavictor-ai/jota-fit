// Busca de alimentos (sem Firebase), testada em search.test.js: sem acento e sem caixa, por nome,
// apelido curto ou marca. Os alimentos da pessoa (próprios e do código de barras) vêm junto com o
// catálogo e ganham no empate. Plural sem resultado tenta o singular ("tomates" → "tomate").
import { normalize } from '../catalog/text.js'

export function buildFoodIndex(items) {
  return items.map((item, order) => ({
    item,
    order,
    name: normalize(item.name),
    aliases: (item.aliases ?? []).map(normalize),
    brand: normalize(item.brand),
    all: normalize(`${item.name} ${(item.aliases ?? []).join(' ')} ${item.brand ?? ''}`),
    mine: item.source === 'proprio' || item.source === 'off',
  }))
}

function startsWord(text, token) {
  return text.startsWith(token) || text.includes(` ${token}`)
}

function everyToken(text, tokens) {
  return Boolean(text) && tokens.every((token) => startsWord(text, token))
}

// 0 apelido exato · 0,5 nome exato · 1 começo do nome · 2 palavras do nome · 3 apelido · 4 marca
// · 5 trecho do nome · 6 palavras em qualquer campo.
export function scoreFood(entry, query, tokens) {
  if (entry.aliases.includes(query)) return 0
  if (entry.name === query) return 0.5
  if (entry.name.startsWith(query)) return 1
  if (everyToken(entry.name, tokens)) return 2
  if (entry.aliases.some((alias) => alias.startsWith(query) || everyToken(alias, tokens))) return 3
  if (entry.brand && (entry.brand.startsWith(query) || everyToken(entry.brand, tokens))) return 4
  if (entry.name.includes(query)) return 5
  if (everyToken(entry.all, tokens)) return 6
  return null
}

// "tomates" → "tomate", "pães" → "pao", "limões" → "limao" (palavras de 4+ letras).
export function singular(query) {
  return query
    .split(' ')
    .map((word) => {
      if (word.length < 4) return word
      if (/(oes|aes)$/.test(word)) return `${word.slice(0, -3)}ao`
      if (/res$/.test(word)) return word.slice(0, -2)
      if (/s$/.test(word)) return word.slice(0, -1)
      return word
    })
    .join(' ')
}

function rank(index, query) {
  const tokens = query.split(' ').filter(Boolean)
  const scored = []
  for (const entry of index) {
    const score = scoreFood(entry, query, tokens)
    if (score != null) scored.push({ entry, score })
  }
  // Empate: os da pessoa, depois favorito, nome mais curto e a ordem do catálogo.
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      Number(b.entry.mine) - Number(a.entry.mine) ||
      Number(Boolean(b.entry.item.favorite)) - Number(Boolean(a.entry.item.favorite)) ||
      a.entry.name.length - b.entry.name.length ||
      a.entry.order - b.entry.order,
  )
  return scored.map(({ entry }) => entry.item)
}

export function searchFoods(index, rawQuery, { limit = 50 } = {}) {
  const query = normalize(rawQuery)
  if (!query) return []
  let results = rank(index, query)
  if (!results.length) {
    const one = singular(query)
    if (one !== query) results = rank(index, one)
  }
  return results.slice(0, limit)
}

// Catálogo + alimentos da pessoa numa lista só. O favorito de um item do catálogo é guardado em
// users/{uid}/foods/{id do catálogo} (source 'catalogo'): marca o item, não duplica.
export function mergeFoods(catalogItems = [], ownFoods = []) {
  const favorites = new Set(ownFoods.filter((food) => food.source === 'catalogo' && food.favorite).map((food) => food.id))
  const mine = ownFoods.filter((food) => food.source !== 'catalogo')
  const catalog = catalogItems.map((item) => ({ ...item, source: 'catalogo', favorite: favorites.has(item.id) }))
  return [...mine, ...catalog]
}
