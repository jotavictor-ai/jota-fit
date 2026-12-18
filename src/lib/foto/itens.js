// Conversão entre itens editáveis da revisão por foto e buildItem do diário de alimentação.
import { buildItem } from '@/lib/food/day.js'
import { round1 } from '@/lib/food/quantity.js'
import { newId } from '@/lib/program/model.js'
import { FAIXAS_ITEM, FOTO_FOOD_SOURCE, MAX_NOME_ITEM } from './config.js'

export function criarRascunhoItem(item, { makeId = () => newId('ft') } = {}) {
  const gramas = Math.max(1, Math.round(Number(item.gramas) || 100))
  const kcal = Math.max(0, Math.round(Number(item.kcal) || 0))
  const proteina = Math.max(0, round1(Number(item.proteina) || 0))
  const carboidrato = Math.max(0, round1(Number(item.carboidrato) || 0))
  const gordura = Math.max(0, round1(Number(item.gordura) || 0))
  return {
    id: item.id ?? makeId(),
    nome: String(item.nome ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOME_ITEM),
    gramas,
    kcal,
    proteina,
    carboidrato,
    gordura,
    confianca: item.confianca ?? null,
    base: { gramas, kcal, proteina, carboidrato, gordura },
  }
}

export function recalcularPorGramas(item, novosGramas) {
  const g = Math.round(Number(novosGramas))
  const [minG, maxG] = FAIXAS_ITEM.gramas
  if (!Number.isFinite(g) || g < minG || g > maxG) return item
  const base = item.base ?? item
  const fator = base.gramas > 0 ? g / base.gramas : 1
  return {
    ...item,
    gramas: g,
    kcal: Math.min(FAIXAS_ITEM.kcal[1], Math.max(0, Math.round(base.kcal * fator))),
    proteina: Math.min(FAIXAS_ITEM.proteina[1], Math.max(0, round1(base.proteina * fator))),
    carboidrato: Math.min(FAIXAS_ITEM.carboidrato[1], Math.max(0, round1(base.carboidrato * fator))),
    gordura: Math.min(FAIXAS_ITEM.gordura[1], Math.max(0, round1(base.gordura * fator))),
  }
}

export function validarRascunhoItem(item) {
  const nome = String(item?.nome ?? '').replace(/\s+/g, ' ').trim()
  if (!nome) return 'Informe o nome do alimento.'
  if (nome.length > MAX_NOME_ITEM) return `O nome pode ter no máximo ${MAX_NOME_ITEM} caracteres.`
  const campos = [
    ['gramas', 'Gramas', 'g'],
    ['kcal', 'Calorias', 'kcal'],
    ['proteina', 'Proteína', 'g'],
    ['carboidrato', 'Carboidrato', 'g'],
    ['gordura', 'Gordura', 'g'],
  ]
  for (const [chave, rotulo, unidade] of campos) {
    const valor = Number(item?.[chave])
    const [min, max] = FAIXAS_ITEM[chave]
    if (!Number.isFinite(valor) || valor < min || valor > max) {
      return `${rotulo} precisa ficar entre ${min} e ${max} ${unidade}.`
    }
  }
  return null
}

export function totaisRascunhos(itens = []) {
  let kcal = 0
  let proteinG = 0
  let carbsG = 0
  let fatG = 0
  for (const item of itens) {
    kcal += Number(item?.kcal) || 0
    proteinG += Number(item?.proteina) || 0
    carbsG += Number(item?.carboidrato) || 0
    fatG += Number(item?.gordura) || 0
  }
  return {
    kcal: Math.round(kcal),
    proteinG: round1(proteinG),
    carbsG: round1(carbsG),
    fatG: round1(fatG),
    fiberG: 0,
  }
}

// Transforma o rascunho revisado em item do dia via buildItem (mesma estrutura dos itens manuais/texto).
export function rascunhoParaFoodItem(item, { slot, now = Date.now(), makeId } = {}) {
  const nome = String(item.nome ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOME_ITEM) || 'Alimento'
  const gramas = Math.max(1, Math.round(Number(item.gramas) || 100))
  const food = {
    id: null,
    name: nome,
    brand: null,
    servingLabel: `${gramas} g`,
    servingGrams: gramas,
    kcal: Math.max(0, Math.round(Number(item.kcal) || 0)),
    proteinG: Math.max(0, round1(Number(item.proteina) || 0)),
    carbsG: Math.max(0, round1(Number(item.carboidrato) || 0)),
    fatG: Math.max(0, round1(Number(item.gordura) || 0)),
    fiberG: 0,
  }
  return buildItem(food, { grams: gramas }, { slot, source: FOTO_FOOD_SOURCE, now, ...(makeId && { makeId }) })
}
