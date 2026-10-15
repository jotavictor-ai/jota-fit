// Busca da biblioteca: sem acento, sem caixa, por nome, apelido ou nome em inglês.
// Relevância: começo do nome > palavra do nome > apelido > inglês > trecho > grupo/equipamento.
// Exceção: apelido idêntico ao que foi digitado ("pulley", "voador") vem logo depois do começo do nome.
import { normalize } from './text.js'

// Textos normalizados calculados uma vez (1.300 itens: a busca fica abaixo de 2 ms).
export function buildIndex(items) {
  return items.map((item, order) => ({
    item,
    order,
    name: normalize(item.name),
    aliases: (item.aliases ?? []).map(normalize),
    en: normalize(item.nameEn),
    all: normalize(`${item.name} ${(item.aliases ?? []).join(' ')} ${item.nameEn ?? ''} ${item.group} ${item.equipment}`),
    curated: (item.aliases?.length ?? 0) > 0,
  }))
}

function startsWord(text, token) {
  return text.startsWith(token) || text.includes(` ${token}`)
}

// 0 = o campo começa com a busca; 1 = toda palavra da busca começa uma palavra do campo.
function fieldLevel(text, query, tokens) {
  if (!text) return null
  if (text.startsWith(query)) return 0
  if (tokens.every((token) => startsWord(text, token))) return 1
  return null
}

function best(levels) {
  let min = null
  for (const level of levels) if (level != null && (min == null || level < min)) min = level
  return min
}

export function scoreEntry(entry, query, tokens) {
  const name = fieldLevel(entry.name, query, tokens)
  if (name === 0) return 0
  if (entry.aliases.includes(query)) return 0.5
  if (name != null) return name // 1 palavra do nome
  const alias = best(entry.aliases.map((text) => fieldLevel(text, query, tokens)))
  if (alias != null) return 2 + alias / 2 // 2 começo do apelido, 2.5 palavra do apelido
  const en = fieldLevel(entry.en, query, tokens)
  if (en != null) return 3 + en / 2 // 3 começo do inglês, 3.5 palavra do inglês
  if (entry.name.includes(query) || entry.aliases.some((text) => text.includes(query)) || entry.en.includes(query)) return 4
  if (tokens.every((token) => startsWord(entry.all, token))) return 5
  return null
}

function matchesFilters(item, { group, equipment, place } = {}) {
  if (group && item.group !== group) return false
  if (equipment?.length && !equipment.includes(item.equipment)) return false
  if (place === 'casa' && item.place === 'academia') return false
  if (place === 'academia' && item.place === 'casa') return false
  return true
}

// Sem texto: a ordem do catálogo (grupo, mais comuns primeiro). Com texto: relevância.
export function searchIndex(index, rawQuery, filters = {}) {
  const query = normalize(rawQuery)
  const candidates = index.filter((entry) => matchesFilters(entry.item, filters))
  if (!query) return candidates.map((entry) => entry.item)
  const tokens = query.split(' ').filter(Boolean)
  const scored = []
  for (const entry of candidates) {
    const score = scoreEntry(entry, query, tokens)
    if (score != null) scored.push({ entry, score })
  }
  // Empate: curado primeiro, na ordem da curadoria (mais comum antes); depois o nome mais curto.
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      Number(b.entry.curated) - Number(a.entry.curated) ||
      (a.entry.curated ? a.entry.order - b.entry.order : 0) ||
      a.entry.name.length - b.entry.name.length ||
      a.entry.order - b.entry.order,
  )
  return scored.map(({ entry }) => entry.item)
}

export function countByGroup(items) {
  const counts = {}
  for (const item of items) counts[item.group] = (counts[item.group] ?? 0) + 1
  return counts
}
