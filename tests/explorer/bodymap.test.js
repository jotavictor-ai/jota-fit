// Testes do mapa muscular, filtro de equipamento e lógica pura de filtragem (Explorer F1, frente MAPA).
import { describe, expect, test } from 'vitest'
import { MUSCLES } from '../../src/lib/catalog/muscles.js'
import { buildContext } from '../../scripts/explorer/context.mjs'
import { renderBodyMap, renderEquipmentFilter } from '../../scripts/explorer/sections/bodymap.mjs'
import {
  buildFilterUrl,
  filterSkills,
  formatFilterStatus,
  matchesSkill,
  parseFilterParams,
  toggleEquipment,
  toggleMuscle,
} from '../../scripts/explorer/client/map.js'

const ctx = buildContext({ env: {} })

function extractMatches(html, regex) {
  return [...html.matchAll(regex)].map((match) => match[1])
}

describe('renderBodyMap: HTML gerado no build', () => {
  test('gera frente e costas em SVG, alternância mobile, status aria-live e aviso MIT', () => {
    const html = renderBodyMap(ctx, { skills: ctx.publishable })

    expect(html).toContain('react-body-highlighter')
    expect(html).toContain('MIT')
    expect(html).toContain('data-map-panel="anterior"')
    expect(html).toContain('data-map-panel="posterior"')
    expect(html).toContain('data-map-view="anterior"')
    expect(html).toContain('data-map-view="posterior"')
    expect(html).toContain('Frente')
    expect(html).toContain('Costas')
    expect(html).toContain('viewBox="0 0 100 200"')
    expect(html).toContain('<polygon points=')
    expect(html).toMatch(/data-filter-status[^>]*aria-live="polite"/)
  })

  test('regiões com skill são alvos clicáveis com nome em português; regiões sem skill não são', () => {
    const html = renderBodyMap(ctx, { skills: ctx.publishable })
    const usedMuscles = new Set(
      ctx.publishable.flatMap((skill) => [...skill.muscles.primary, ...skill.muscles.secondary]),
    )
    const unusedMuscles = MUSCLES.filter((key) => !usedMuscles.has(key))

    const svgTargets = new Set(extractMatches(html, /<polygon[^>]*data-muscle="([a-z-]+)"[^>]*role="button"/g))
    const listTargets = new Set(extractMatches(html, /data-muscle-option="([a-z-]+)"/g))

    expect(svgTargets).toEqual(usedMuscles)
    expect(listTargets).toEqual(usedMuscles)

    for (const key of usedMuscles) {
      const label = ctx.muscleLabel(key)
      expect(html).toContain(`data-muscle="${key}"`)
      expect(html).toContain(`aria-label="${label}"`)
      expect(html).toContain(`data-muscle-option="${key}"`)
      expect(html).toContain(`>${label}<`)
    }

    for (const key of unusedMuscles) {
      expect(html).not.toContain(`data-muscle="${key}"`)
      expect(html).not.toContain(`data-muscle-option="${key}"`)
      expect(html).toContain(`data-muscle-inactive="${key}"`)
    }
  })

  test('na página do músculo, a região selecionada já nasce marcada no HTML e sem travar em região sem skill', () => {
    const html = renderBodyMap(ctx, {
      skills: ctx.publishable,
      selected: ['front-deltoids', 'back-deltoids'],
    })

    expect(html).toContain('data-selected="front-deltoids"')
    expect(html).toMatch(/data-muscle="front-deltoids"[^>]*aria-pressed="true"/)
    expect(html).toMatch(/data-muscle-option="front-deltoids"[^>]*aria-pressed="true"/)
    // back-deltoids não tem skill na leva da parada de mão: não vira alvo clicável.
    expect(html).not.toContain('data-muscle="back-deltoids"')
    expect(html).toContain('data-muscle-inactive="back-deltoids"')
  })

  test('músculo selecionado só nas costas inicia a vista mobile em posterior', () => {
    const html = renderBodyMap(ctx, {
      skills: ctx.publishable,
      selected: ['trapezius'],
    })

    expect(html).toContain('data-view="posterior"')
    expect(html).toMatch(/data-map-view="posterior"[^>]*aria-pressed="true"/)
    expect(html).toMatch(/data-map-view="anterior"[^>]*aria-pressed="false"/)
  })
})

describe('renderEquipmentFilter: chips com equipamentos presentes nas skills', () => {
  test('oferece Tudo e apenas os equipamentos usados pelas skills publicáveis', () => {
    const html = renderEquipmentFilter(ctx, { skills: ctx.publishable })
    const options = extractMatches(html, /data-equipment-option="([a-z-]+)"/g)

    expect(html).toContain('class="jf-chip jf-map-chip"')
    expect(html).toMatch(/data-equipment-all[^>]*aria-pressed="true"[^>]*>Tudo</)
    expect(options).toEqual(['chao', 'parede', 'banco'])
    expect(html).toContain('Só o chão')
    expect(html).toContain('Parede')
    expect(html).toContain('Banco ou degrau')
    expect(html).not.toContain('barra-fixa')
    expect(html).not.toContain('argolas')
    expect(html).not.toContain('paralelas')
  })

  test('adapta as opções para qualquer conjunto de skills recebido', () => {
    const sample = [
      { id: 'barra', equipment: ['barra-fixa'], muscles: { primary: ['upper-back'], secondary: ['biceps'] } },
      { id: 'argola', equipment: ['argolas'], muscles: { primary: ['chest'], secondary: ['triceps'] } },
    ]
    const html = renderEquipmentFilter(ctx, { skills: sample })
    const options = extractMatches(html, /data-equipment-option="([a-z-]+)"/g)

    expect(options).toEqual(['barra-fixa', 'argolas'])
    expect(html).toContain('Barra fixa')
    expect(html).toContain('Argolas')
    expect(html).not.toContain('Só o chão')
  })

  test('fica oculto quando nenhuma skill informa equipamento', () => {
    const html = renderEquipmentFilter(ctx, { skills: [{ id: 'x', equipment: [] }] })
    expect(html).toMatch(/data-equipment-filter[^>]*hidden/)
  })
})

describe('lógica pura de filtragem (map.js)', () => {
  const sample = ctx.publishable.map((skill) => ({
    id: skill.id,
    muscles: [...skill.muscles.primary, ...skill.muscles.secondary].join(' '),
    equipment: skill.equipment.join(' '),
  }))

  test('sem filtros devolve todas as skills', () => {
    expect(filterSkills(sample, {})).toHaveLength(10)
  })

  test('filtra só por músculo', () => {
    const chest = filterSkills(sample, { muscles: ['chest'] })
    expect(chest.map((item) => item.id).sort()).toEqual(['flexao-escapular', 'flexao-ombro-frente'])
    expect(matchesSkill(sample[0], { muscle: 'front-deltoids' })).toBe(true)
  })

  test('filtra só por equipamento (um ou vários com lógica OU)', () => {
    const wall = filterSkills(sample, { equipment: ['parede'] })
    expect(wall.map((item) => item.id).sort()).toEqual(['parada-parede-barriga', 'parada-parede-costas'])

    const wallOrBench = filterSkills(sample, { equipment: ['parede', 'banco'] })
    expect(wallOrBench.map((item) => item.id).sort()).toEqual([
      'parada-parede-barriga',
      'parada-parede-costas',
      'pike-inclinada',
      'pike-pes-elevados',
    ])
  })

  test('filtra combinando músculo e equipamento', () => {
    const both = filterSkills(sample, { muscles: ['trapezius'], equipment: ['banco'] })
    expect(both.map((item) => item.id).sort()).toEqual(['pike-inclinada', 'pike-pes-elevados'])
  })

  test('devolve lista vazia quando não há combinação compatível', () => {
    expect(filterSkills(sample, { muscles: ['chest'], equipment: ['parede'] })).toEqual([])
    expect(filterSkills(sample, { equipment: ['barra-fixa'] })).toEqual([])
  })

  test('alterna seleção de músculo e equipamento corretamente', () => {
    expect(toggleMuscle([], 'chest')).toEqual(['chest'])
    expect(toggleMuscle(['chest'], 'abs')).toEqual(['abs'])
    expect(toggleMuscle(['abs'], 'abs')).toEqual([])

    expect(toggleEquipment([], 'chao')).toEqual(['chao'])
    expect(toggleEquipment(['chao'], 'parede')).toEqual(['chao', 'parede'])
    expect(toggleEquipment(['chao', 'parede'], 'chao')).toEqual(['parede'])
  })

  test('lê e serializa query string preservando origem e utm', () => {
    const parsed = parseFilterParams('?origem=qr-apice&musculo=front-deltoids&equipamento=chao,parede')
    expect(parsed).toEqual({
      muscles: ['front-deltoids'],
      equipment: ['chao', 'parede'],
      hasMuscleParam: true,
      hasEquipmentParam: true,
    })

    const next = buildFilterUrl('/calistenia/?origem=qr-apice&utm_source=instagram', {
      muscles: ['chest'],
      equipment: ['chao'],
    })
    expect(next).toBe('/calistenia/?origem=qr-apice&utm_source=instagram&musculo=chest&equipamento=chao')

    const cleared = buildFilterUrl(next, { muscles: [], equipment: [] })
    expect(cleared).toBe('/calistenia/?origem=qr-apice&utm_source=instagram')
  })

  test('formata anúncio acessível sem travessão e com concordância correta', () => {
    const muscleLabels = { chest: 'Peito', 'front-deltoids': 'Ombro (frente)' }
    const equipmentLabels = { parede: 'Parede', chao: 'Só o chão' }

    expect(formatFilterStatus(10, {})).toBe('10 skills disponíveis.')
    expect(formatFilterStatus(1, {})).toBe('1 skill disponível.')
    expect(formatFilterStatus(2, { muscles: ['chest'], muscleLabels })).toBe('2 skills para Peito.')
    expect(formatFilterStatus(1, { muscles: ['front-deltoids'], equipment: ['chao'], muscleLabels, equipmentLabels })).toBe(
      '1 skill para Ombro (frente) e Só o chão.',
    )
    expect(formatFilterStatus(0, { muscles: ['chest'], equipment: ['parede'], muscleLabels, equipmentLabels })).toBe(
      'Nenhuma skill encontrada para Peito e Parede.',
    )
    expect(formatFilterStatus(0, { equipment: ['barra-fixa'], equipmentLabels })).toBe(
      'Nenhuma skill encontrada para esse filtro.',
    )
  })
})
