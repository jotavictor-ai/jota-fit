// Testes da frente POSES-B: as 34 novas poses de agachamento, flexão/extensão de perna, core e mobilidade.
import { describe, expect, test } from 'vitest'
import { loadCatalog } from '../../scripts/explorer/context.mjs'
import { POSE_STATES, renderPoseSvg } from '../../src/lib/pose/render.js'
import { validatePose } from '../../src/lib/pose/schema.js'

const TARGET_34 = [
  // agachamento (5)
  'agachamento-lateral',
  'agachamento-bulgaro',
  'pistol-assistido',
  'shrimp',
  'shrimp-avancado',
  // flexao-perna (5)
  'ponte-unilateral',
  'flexao-perna-deslizante',
  'nordica-elastico',
  'nordica-negativa',
  'nordica',
  // extensao-perna (4)
  'nordica-inversa-parcial',
  'nordica-inversa-negativa',
  'nordica-inversa',
  'sissy-squat',
  // core (10)
  'prancha-lateral',
  'elevacao-joelhos',
  'tuck-l-sit',
  'l-sit',
  'elevacao-pernas',
  'toes-to-bar',
  'straddle-l',
  'dragon-flag',
  'v-sit',
  'manna',
  // mobilidade (10)
  'mob-dobra-pe',
  'mob-pike-sentado',
  'mob-compressao-pike',
  'mob-sapo',
  'mob-afastamento-sentado',
  'mob-pancake-antebracos',
  'mob-pancake',
  'mob-espacate-lateral-alto',
  'mob-espacate-lateral',
  'mob-ombro-parede',
]

const POSES_B_TRACKS = ['agachamento', 'flexao-perna', 'extensao-perna', 'core', 'mobilidade']

describe('frente POSES-B: 34 novas poses de pernas, core e mobilidade', () => {
  const catalog = loadCatalog()
  const byId = new Map(catalog.skills.map((skill) => [skill.id, skill]))

  test('todas as 34 skills alvo têm pose válida pelo schema atual e alt descritivo em português', () => {
    expect(TARGET_34).toHaveLength(34)
    for (const id of TARGET_34) {
      const skill = byId.get(id)
      expect(skill, `skill ausente no catálogo: ${id}`).toBeDefined()
      expect(skill.pose, `pose ausente: ${id}`).not.toBeNull()
      expect(validatePose(skill.pose, id), id).toEqual([])
      expect(skill.pose.alt.trim().length, `alt curto: ${id}`).toBeGreaterThanOrEqual(20)
      expect(skill.pose.alt, `travessão proibido em alt: ${id}`).not.toMatch(/[—–]/)
    }
  })

  test('as 5 trilhas da frente ficam 100% cobertas com poses válidas (39 skills no total)', () => {
    const trackSkills = catalog.skills.filter((skill) => POSES_B_TRACKS.includes(skill.track))
    expect(trackSkills).toHaveLength(39)
    for (const skill of trackSkills) {
      expect(skill.pose, `skill sem pose: ${skill.id}`).not.toBeNull()
      expect(validatePose(skill.pose, skill.id), skill.id).toEqual([])
    }
  })

  test('todas as 34 figuras renderizam SVG válido, mesmo viewBox e abaixo de 4096 bytes nos 4 estados', () => {
    const viewBoxes = new Set()
    for (const id of TARGET_34) {
      const skill = byId.get(id)
      for (const state of POSE_STATES) {
        const svg = renderPoseSvg(skill.pose, { state, title: skill.name, idSuffix: `-${id}-${state}` })
        expect(svg, `${id} (${state})`).toBeTypeOf('string')
        expect(svg, `${id} (${state})`).not.toMatch(/NaN|undefined|Infinity/)
        expect(svg, `${id} (${state})`).toContain(`jf-pose--${state}`)
        const bytes = Buffer.byteLength(svg, 'utf8')
        expect(bytes, `${id} (${state}): ${bytes} bytes`).toBeLessThan(4096)
        const vb = svg.match(/viewBox="([^"]+)"/)?.[1]
        expect(vb, `${id} (${state})`).toBe('0 0 240 240')
        viewBoxes.add(vb)
      }
    }
    expect(viewBoxes.size).toBe(1)
  })

  test('vizinhas próximas geram geometrias distintas entre si', () => {
    const groups = [
      ['nordica-elastico', 'nordica-negativa', 'nordica'],
      ['nordica-inversa-parcial', 'nordica-inversa-negativa', 'nordica-inversa'],
      ['tuck-l-sit', 'l-sit', 'straddle-l', 'v-sit', 'manna'],
      ['mob-afastamento-sentado', 'mob-pancake-antebracos', 'mob-pancake'],
      ['mob-espacate-lateral-alto', 'mob-espacate-lateral'],
      ['agachamento', 'agachamento-lateral', 'agachamento-bulgaro', 'pistol-assistido', 'pistol', 'shrimp', 'shrimp-avancado'],
      ['prancha', 'prancha-lateral'],
      ['elevacao-joelhos', 'elevacao-pernas', 'toes-to-bar'],
    ]

    for (const ids of groups) {
      const svgs = ids.map((id) => renderPoseSvg(byId.get(id).pose, { state: 'disponivel', idSuffix: '-cmp' }))
      expect(new Set(svgs).size, `colisão visual em ${ids.join(', ')}`).toBe(ids.length)
    }
  })
})
