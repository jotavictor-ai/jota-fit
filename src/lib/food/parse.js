// "Escrever o que comi" (sem Firebase), testado em parse.test.js. Porte de parseNutritionText da
// Praxis: acha a refeição no texto, separa os trechos, lê a quantidade e casa cada trecho com um
// alimento (busca com apelidos). Não grava nada: a tela mostra para revisar e trocar antes de lançar.
import { normalize } from '../catalog/text.js'
import { newId } from '../program/model.js'
import { searchFoods } from './search.js'

// Da mais específica para a mais genérica. "café" sozinho é comida; refeição é "no café", "café da manhã".
const SLOT_HINTS = [
  { slot: 'lanche', re: /\b(lanche da manha|lanche da tarde|lanche da noite|pre treino|pos treino)\b/ },
  { slot: 'cafe', re: /\b(cafe da manha|desjejum|no cafe|de manha|pela manha)\b/ },
  { slot: 'almoco', re: /\b(almoco|almocei)\b/ },
  { slot: 'jantar', re: /\b(jantar|janta|jantei)\b/ },
  { slot: 'ceia', re: /\b(ceia|antes de dormir)\b/ },
  { slot: 'lanche', re: /\b(lanche|lanchei)\b/ },
]

// Trechos que falam da refeição ou do ato de comer saem do texto antes de separar os alimentos.
const NOISE = [
  /\b(?:no|na|pro|pra|para o|para a|de|do|da|ao|meu|minha)?\s*(?:cafe da manha|desjejum|lanche da (?:manha|tarde|noite)|pre treino|pos treino|almoco|jantar|janta|ceia|lanche)\b/g,
  /\b(?:no|pro|pra) cafe\b/g,
  /\b(?:de|pela) manha\b/g,
  /\bantes de dormir\b/g,
  /\b(?:hoje|ontem|eu|comi|tomei|bebi|almocei|jantei|lanchei)\b/g,
]

const WORD_NUMBERS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, meio: 0.5, meia: 0.5 }

export function detectSlot(text) {
  const clean = normalize(text)
  return SLOT_HINTS.find((hint) => hint.re.test(clean))?.slot ?? null
}

const MARKS = /[\u0300-\u036f]/g

// Um caractere vira um caractere (sem acento, sem caixa): as posições batem com o texto original,
// e a revisão mostra o trecho como a pessoa escreveu ("100g de feijão", não "feijao").
function foldChar(char) {
  const folded = char.normalize('NFD').replace(MARKS, '').toLowerCase()
  return folded.length === 1 ? folded : ' '
}

function cleanText(text) {
  return String(text ?? '')
    .split('')
    .map(foldChar)
    .join('')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[^a-z0-9.,;+/\n]/g, ' ')
    .replace(/\.(?!\d)|(?<!\d)\./g, ' ')
}

// "/" não separa: "1/2 xícara" é meia xícara.
const SEPARATOR = /\n|,|;|\+|\be\b|\bcom\b|\bmais\b/g

// Trechos de alimento: separa por vírgula, "+", ";", quebra de linha, " e ", " com " e " mais ".
// { text: trecho normalizado (para casar), original: como foi escrito (para mostrar) }.
export function phrasesOf(raw) {
  const source = String(raw ?? '')
  let clean = cleanText(source)
  for (const pattern of NOISE) clean = clean.replace(pattern, (match) => ' '.repeat(match.length))
  const bounds = []
  let from = 0
  for (const match of clean.matchAll(SEPARATOR)) {
    bounds.push([from, match.index])
    from = match.index + match[0].length
  }
  bounds.push([from, clean.length])
  const phrases = []
  for (const [startAt, endAt] of bounds) {
    let first = startAt
    let last = endAt - 1
    while (first <= last && clean[first] === ' ') first += 1
    while (last >= first && clean[last] === ' ') last -= 1
    if (first > last) continue
    const text = clean.slice(first, last + 1).replace(/\s+/g, ' ')
    if (text.length < 2 || !/[a-z]/.test(text)) continue
    phrases.push({ text, original: source.slice(first, last + 1).replace(/\s+/g, ' ') })
  }
  return phrases
}

export function splitPhrases(text) {
  return phrasesOf(text).map((phrase) => phrase.text)
}

const UNIT = '(?:x|un|unid|unidades?|porcoes?|porcao|fatias?|scoops?|colher(?:es)?(?: de (?:sopa|cha))?|copos?|xicaras?|potes?|latas?|conchas?|pedacos?|bifes?)'

// "150g frango", "frango 150 g", "200 ml de leite", "2 ovos", "1 colher de azeite", "meia xícara de aveia".
export function extractQuantity(phrase) {
  let text = phrase.trim()
  const word = text.match(/^([a-z]+)\s+(.+)$/)
  if (word && WORD_NUMBERS[word[1]] != null) text = `${WORD_NUMBERS[word[1]]} ${word[2]}`
  // Fração no começo: "1/2 abacate", "3/4 de xícara".
  const fraction = text.match(/^(\d+)\s*\/\s*(\d+)\s+(.+)$/)
  if (fraction && Number(fraction[2]) > 0) text = `${Math.round((Number(fraction[1]) / Number(fraction[2])) * 100) / 100} ${fraction[3]}`
  const strip = (rest) => rest.replace(/^(?:de|do|da|dos|das)\s+/, '').trim()

  const gramsFirst = text.match(/^(\d+(?:\.\d+)?)\s*(?:g|gr|grs|gramas?|ml)\s+(.+)$/)
  if (gramsFirst) return { grams: Number(gramsFirst[1]), rest: strip(gramsFirst[2]) }
  const gramsLast = text.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*(?:g|gr|grs|gramas?|ml)$/)
  if (gramsLast) return { grams: Number(gramsLast[2]), rest: strip(gramsLast[1]) }
  const units = text.match(new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(?:de\\s+)?${UNIT}?\\s+(.+)$`))
  if (units) return { servings: Number(units[1]), rest: strip(units[2]) }
  return { rest: strip(text) }
}

// Candidatos para revisar: alimento sugerido, outras opções, quantidade e refeição.
export function parseNutritionText(text, { index, slot = null, limit = 4, makeId = () => newId('tx') } = {}) {
  const raw = String(text ?? '').trim()
  const detected = detectSlot(raw)
  const result = { text: raw, slot: detected ?? slot ?? 'extra', slotFound: Boolean(detected), candidates: [], unmatched: [] }
  if (!raw) return result
  for (const { text: phrase, original } of phrasesOf(raw)) {
    const { grams, servings, rest } = extractQuantity(phrase)
    if (!rest || rest.length < 2) continue
    const found = searchFoods(index, rest, { limit })
    if (!found.length) {
      result.unmatched.push(original)
      continue
    }
    const food = found[0]
    // Gramas num alimento sem peso por porção: 1 porção (a pessoa ajusta na revisão).
    const quantity = grams != null && (food.servingGrams > 0 || food.per?.grams > 0) ? { grams } : { servings: servings ?? 1 }
    result.candidates.push({ id: makeId(), phrase: original, query: rest, food, alternatives: found.slice(1), quantity })
  }
  return result
}
