import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { buildIndex, countByGroup, searchIndex } from './search.js'
import { normalize } from './text.js'

const { items } = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../public/catalog/exercises.v1.json'), 'utf8'))
const index = buildIndex(items)
const names = (query, filters) => searchIndex(index, query, filters).map((item) => item.name)

function fixture(name, extra = {}) {
  return { id: normalize(name).replace(/ /g, '-'), name, nameEn: null, aliases: [], group: 'Costas', equipment: 'Polia', place: 'academia', ...extra }
}

describe('normalize', () => {
  test('sem acento, sem caixa, pontuação vira espaço', () => {
    expect(normalize('Tríceps Testa')).toBe('triceps testa')
    expect(normalize('  Flexão  de BRAÇO ')).toBe('flexao de braco')
    expect(normalize('pull-up')).toBe('pull up')
    expect(normalize(null)).toBe('')
  })
})

describe('busca no catálogo real', () => {
  test('"puxada" acha a puxada alta primeiro', () => {
    expect(names('puxada')[0]).toBe('Puxada alta')
  })

  test('apelido de academia acha o exercício', () => {
    expect(names('puxador')[0]).toBe('Puxada alta')
    expect(names('pulley').slice(0, 3)).toContain('Puxada alta')
    expect(names('voador')[0]).toBe('Voador (peck deck)')
    expect(names('peck deck')[0]).toBe('Voador (peck deck)')
    expect(names('serrote')[0]).toBe('Remada unilateral com halter (serrote)')
    expect(names('elevação pélvica')[0]).toBe('Ponte de glúteo com barra')
    expect(names('gêmeos')[0]).toMatch(/^Panturrilha/)
    expect(names('cavalinho')[0]).toBe('Remada cavalinho')
  })

  test('sem acento e sem caixa', () => {
    expect(names('TRICEPS TESTA')[0]).toBe('Tríceps testa')
    expect(names('flexao')[0]).toBe('Flexão de braço')
    expect(names('bulgaro')[0]).toBe('Agachamento búlgaro')
    expect(names('elevacao lateral')[0]).toBe('Elevação lateral com halteres')
  })

  test('nome em inglês também acha', () => {
    expect(names('lat pulldown')[0]).toBe('Puxada alta')
    expect(names('barbell bench press')[0]).toBe('Supino reto com barra')
    expect(names('romanian deadlift')).toContain('Levantamento terra romeno')
  })

  test('mais de uma palavra, em qualquer ordem', () => {
    expect(names('rosca martelo')[0]).toBe('Rosca martelo')
    expect(names('supino halter').slice(0, 3)).toContain('Supino reto com halteres')
    expect(names('martelo rosca')).toContain('Rosca martelo')
  })

  test('nada encontrado devolve lista vazia', () => {
    expect(names('xyzw')).toEqual([])
  })

  test('filtros: grupo, equipamento e local', () => {
    const chest = searchIndex(index, '', { group: 'Peito' })
    expect(chest.length).toBeGreaterThan(100)
    expect(chest.every((item) => item.group === 'Peito')).toBe(true)
    expect(chest[0].name).toBe('Supino reto com barra')

    const dumbbells = searchIndex(index, 'rosca', { equipment: ['Halter'] })
    expect(dumbbells.length).toBeGreaterThan(5)
    expect(dumbbells.every((item) => item.equipment === 'Halter')).toBe(true)

    const home = searchIndex(index, '', { place: 'casa' })
    expect(home.every((item) => item.place !== 'academia')).toBe(true)
    const gym = searchIndex(index, '', { place: 'academia' })
    expect(gym.every((item) => item.place !== 'casa')).toBe(true)
    expect(home.length + gym.length).toBeGreaterThanOrEqual(items.length)
  })

  test('rápido: 300 buscas no catálogo inteiro em bem menos de 100 ms cada', () => {
    const queries = ['p', 'pu', 'pux', 'puxada', 'supino inclinado', 'rosca', 'flexao', 'leg press', 'x', 'agachamento livre barra']
    const start = performance.now()
    for (let i = 0; i < 30; i += 1) for (const query of queries) searchIndex(index, query)
    const perQuery = (performance.now() - start) / (30 * queries.length)
    expect(perQuery).toBeLessThan(10)
  })

  test('contagem por grupo', () => {
    const counts = countByGroup(items)
    expect(Object.values(counts).reduce((sum, n) => sum + n, 0)).toBe(items.length)
    expect(counts['Cardio']).toBeGreaterThan(10)
  })
})

describe('ordem de relevância', () => {
  const entries = buildIndex([
    fixture('Remada com puxada (inglês)', { nameEn: 'puxada row' }),
    fixture('Polia baixa', { aliases: ['puxada baixa'] }),
    fixture('Barra puxada'),
    fixture('Puxada na polia'),
    fixture('Apuxadaz'),
    fixture('Remada', { group: 'Costas', equipment: 'Puxadores' }),
  ])

  test('começo do nome > palavra do nome > apelido > inglês > trecho > grupo/equipamento', () => {
    expect(searchIndex(entries, 'puxada').map((item) => item.name)).toEqual([
      'Puxada na polia',
      'Barra puxada',
      'Remada com puxada (inglês)',
      'Polia baixa',
      'Apuxadaz',
    ])
    expect(searchIndex(entries, 'puxador').map((item) => item.name)).toEqual(['Remada'])
  })

  test('apelido idêntico ao digitado vem logo depois do começo do nome', () => {
    const list = buildIndex([fixture('Tríceps na polia (pulley)'), fixture('Puxada alta', { aliases: ['pulley'] }), fixture('Pulley baixo')])
    expect(searchIndex(list, 'pulley').map((item) => item.name)).toEqual(['Pulley baixo', 'Puxada alta', 'Tríceps na polia (pulley)'])
  })

  test('empate: curado primeiro, na ordem da curadoria; depois o nome mais curto', () => {
    const tie = buildIndex([
      fixture('Rosca direta com barra comprida'),
      fixture('Rosca direta'),
      fixture('Rosca curada mais comum, nome longo', { aliases: ['x'] }),
      fixture('Rosca curada', { aliases: ['y'] }),
    ])
    expect(searchIndex(tie, 'rosca').map((item) => item.name)).toEqual([
      'Rosca curada mais comum, nome longo',
      'Rosca curada',
      'Rosca direta',
      'Rosca direta com barra comprida',
    ])
  })
})
