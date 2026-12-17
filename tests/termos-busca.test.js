import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'
import { normalize, summarize } from '../scripts/termos-busca.mjs'

const ROOT = resolve(import.meta.dirname, '..')

describe('termos de busca', () => {
  test('lista tem os 62 termos da parada de mão e os do muscle up, sem repetição', () => {
    const { grupos } = parse(readFileSync(resolve(ROOT, 'content/explorer/termos-busca.yaml'), 'utf8'))
    const all = grupos.flatMap((group) => group.termos.map(normalize))
    expect(all.length).toBeGreaterThanOrEqual(62)
    expect(new Set(all).size).toBe(all.length)
    for (const group of grupos) for (const prefix of group.paginas) expect(prefix.startsWith('/calistenia/')).toBe(true)
  })

  test('soma por termo sem acento, confere a página certa e separa buscas fora da lista', () => {
    const groups = [{ grupo: 'Hub', paginas: ['/calistenia/primeira-parada-de-mao/'], termos: ['parada de mão', 'handstand'] }]
    const rows = [
      { keys: ['parada de mao', 'https://jota-fit.web.app/calistenia/primeira-parada-de-mao/'], clicks: 1, impressions: 10, position: 8 },
      { keys: ['Parada de mão', 'https://jota-fit.web.app/calistenia/skill/parada-de-mao-livre/'], clicks: 0, impressions: 30, position: 12 },
      { keys: ['bananeira na parede', 'https://jota-fit.web.app/calistenia/skill/parada-na-parede-de-costas/'], clicks: 0, impressions: 4, position: 20 },
    ]
    const { grupos, outras } = summarize(groups, rows)
    const [parada, handstand] = grupos[0].termos
    expect(parada).toMatchObject({ impressoes: 40, cliques: 1, posicao: 11, paginaCerta: true })
    expect(handstand).toMatchObject({ impressoes: 0, paginaCerta: null })
    expect(outras).toEqual([{ consulta: 'bananeira na parede', impressoes: 4, cliques: 0, paginas: ['/calistenia/skill/parada-na-parede-de-costas/'] }])
  })
})
