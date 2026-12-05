import { describe, expect, it } from 'vitest'
import catalog from '../../../public/catalog/skills.v1.json'
import { MAP_GROUPS, tracksForGroup, trailBranches } from './groups.js'

describe('grupos do mapa', () => {
  it('mostra quatro grupos com os nomes do app', () => {
    expect(MAP_GROUPS.map((group) => group.label)).toEqual(['Push', 'Pull', 'Pernas', 'Core e mobilidade'])
  })

  it.each([
    ['push', ['empurrar-cima', 'empurrar-frente', 'bandeira']],
    ['pull', ['puxar-vertical', 'puxar-horizontal', 'bandeira']],
    ['legs', ['agachamento', 'flexao-perna', 'extensao-perna']],
    ['transversal', ['core', 'mobilidade']],
  ])('preserva as trilhas de %s na ordem do mapa', (group, ids) => {
    expect(tracksForGroup(catalog.tracks, group).map((t) => t.id)).toEqual(ids)
  })

  it('pendura as variantes no principal mesmo quando aparecem antes dele', () => {
    const items = [{ id: 'argolas', variantOf: 'maltesa' }, { id: 'planche' }, { id: 'maltesa' }]
    expect(trailBranches(items)).toEqual([
      { skill: items[1], variants: [] },
      { skill: items[2], variants: [items[0]] },
    ])
  })
})
