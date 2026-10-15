import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { buildItem } from './day.js'
import { detectSlot, extractQuantity, parseNutritionText, splitPhrases } from './parse.js'
import { buildFoodIndex, mergeFoods } from './search.js'

const { items } = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../public/catalog/foods.v1.json'), 'utf8'))
const index = buildFoodIndex(mergeFoods(items))

function ids() {
  let count = 0
  return () => `t${++count}`
}

const parse = (text, options = {}) => parseNutritionText(text, { index, makeId: ids(), ...options })
const summary = (result) => result.candidates.map((candidate) => [candidate.food.name, candidate.quantity])

describe('escrever o que comi (porte de parseNutritionText)', () => {
  test('"2 ovos e 100g de arroz no café": refeição, alimentos e quantidades', () => {
    const result = parse('2 ovos e 100g de arroz no café')
    expect(result.slot).toBe('cafe')
    expect(result.slotFound).toBe(true)
    expect(summary(result)).toEqual([
      ['Ovo de galinha inteiro', { servings: 2 }],
      ['Arroz branco cozido', { grams: 100 }],
    ])
    expect(result.unmatched).toEqual([])
  })

  test('almoço com vírgula, gramas antes e depois e item sem quantidade', () => {
    const result = parse('Almocei 150g de arroz, frango 120 g e feijão')
    expect(result.slot).toBe('almoco')
    expect(summary(result)).toEqual([
      ['Arroz branco cozido', { grams: 150 }],
      ['Frango peito grelhado', { grams: 120 }],
      ['Feijão carioca cozido', { servings: 1 }],
    ])
  })

  test('lanche com "+", número por extenso, colher e scoop', () => {
    const result = parse('no lanche: uma banana + 1 scoop de whey + 1 colher de pasta de amendoim')
    expect(result.slot).toBe('lanche')
    expect(summary(result)).toEqual([
      ['Banana prata', { servings: 1 }],
      ['Whey protein concentrado', { servings: 1 }],
      ['Pasta de amendoim', { servings: 1 }],
    ])
  })

  test('decimal com vírgula, ml e plural', () => {
    const result = parse('jantei 1,5 pães e 200 ml de leite')
    expect(result.slot).toBe('jantar')
    expect(summary(result)).toEqual([
      ['Pão francês', { servings: 1.5 }],
      ['Leite integral', { grams: 200 }],
    ])
  })

  test('"café" sozinho é comida; "de manhã" diz a refeição', () => {
    const result = parse('café com leite de manhã')
    expect(result.slot).toBe('cafe')
    expect(summary(result).map(([name]) => name)).toEqual(['Café sem açúcar', 'Leite integral'])
  })

  test('o trecho volta como foi escrito (acento e caixa) para a revisão', () => {
    const result = parse('Almocei 150g de Arroz, 100g de feijão 🍛 e Frango 120 g')
    expect(result.candidates.map((candidate) => candidate.phrase)).toEqual(['150g de Arroz', '100g de feijão', 'Frango 120 g'])
    expect(summary(result).map(([name]) => name)).toEqual(['Arroz branco cozido', 'Feijão carioca cozido', 'Frango peito grelhado'])
  })

  test('fração é quantidade, não separador: "1/2 abacate" é meio', () => {
    expect(summary(parse('2 ovos, 1/2 abacate e 1/2 xícara de aveia'))).toEqual([
      ['Ovo de galinha inteiro', { servings: 2 }],
      ['Abacate', { servings: 0.5 }],
      ['Aveia em flocos', { servings: 0.5 }],
    ])
    expect(extractQuantity('3/4 de xicara de aveia')).toEqual({ servings: 0.75, rest: 'aveia' })
  })

  test('o que não reconhece fica em "não reconheci", o resto segue', () => {
    const result = parse('comi pastel de vento e 2 ovos')
    expect(result.unmatched).toEqual(['pastel de vento'])
    expect(summary(result)).toEqual([['Ovo de galinha inteiro', { servings: 2 }]])
  })

  test('sem refeição no texto: a refeição da tela; texto vazio não acha nada', () => {
    expect(parse('2 ovos', { slot: 'lanche' })).toMatchObject({ slot: 'lanche', slotFound: false })
    expect(parse('   ', { slot: 'ceia' })).toMatchObject({ slot: 'ceia', candidates: [], unmatched: [] })
  })

  test('cada candidato traz outras opções para trocar', () => {
    const [rice] = parse('100g de arroz').candidates
    expect(rice.alternatives.map((food) => food.name)).toContain('Arroz integral cozido')
  })

  test('confirmar vira itens com a origem "texto" e o total bate', () => {
    const result = parse('2 ovos e 100g de arroz no café')
    const makeId = ids()
    const lancados = result.candidates.map((candidate) => buildItem(candidate.food, candidate.quantity, { slot: result.slot, source: 'texto', now: 1, makeId }))
    expect(lancados.map((item) => [item.name, item.kcal, item.source, item.slot])).toEqual([
      ['Ovo de galinha inteiro', 148, 'texto', 'cafe'],
      ['Arroz branco cozido', 130, 'texto', 'cafe'],
    ])
  })
})

describe('peças do parse', () => {
  test('refeição pelo texto', () => {
    expect(detectSlot('no café da manhã comi pão')).toBe('cafe')
    expect(detectSlot('pós-treino: whey')).toBe('lanche')
    expect(detectSlot('antes de dormir, iogurte')).toBe('ceia')
    expect(detectSlot('1 café')).toBeNull()
  })

  test('trechos e quantidades', () => {
    expect(splitPhrases('2 ovos, pão com manteiga\n1 café')).toEqual(['2 ovos', 'pao', 'manteiga', '1 cafe'])
    expect(extractQuantity('meia xicara de aveia')).toEqual({ servings: 0.5, rest: 'aveia' })
    expect(extractQuantity('frango 150g')).toEqual({ grams: 150, rest: 'frango' })
    expect(extractQuantity('2 fatias de pao integral')).toEqual({ servings: 2, rest: 'pao integral' })
    expect(extractQuantity('feijao')).toEqual({ rest: 'feijao' })
  })
})
