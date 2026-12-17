// Fundação do Explorer: campos novos do catálogo (publishable, equipment, placement) e o contexto das páginas.
import { describe, expect, test } from 'vitest'
import { buildSkillsCatalog } from '../../src/lib/catalog/skills.js'
import { buildContext, loadCatalog, loadSite } from '../../scripts/explorer/context.mjs'

const PARADA = ['flexao-escapular', 'flexao-ombro-frente', 'pike-inclinada', 'flexao-pike', 'pike-pes-elevados', 'parada-cabeca', 'chute-parada', 'parada-parede-costas', 'parada-parede-barriga', 'parada-livre']

const skill = (id, extra = {}) => ({
  id, name: id, tier: 1, prereqs: [], kind: 'reps', target: { sets: 1, value: 5 }, criterion: 'cinco seguidas',
  cues: ['um dois três', 'quatro cinco', 'seis sete'], commonErrors: ['erro um', 'erro dois'],
  progressions: [{ text: 'faça devagar' }], muscles: { primary: ['chest'] }, source: 'joao', ...extra,
})
const track = (extra = {}) => ({ id: 'base', name: 'Base', short: 'Base', description: 'Base.', order: 1, icon: 'base', tone: '41 92% 58%', group: 'push', ...extra })
const build = (trackExtra, skills = [skill('a'), skill('b', { tier: 2, prereqs: ['a'] })]) =>
  buildSkillsCatalog([{ file: 'base.yaml', track: track(trackExtra), skills }], new Set())

describe('catálogo: campos do Explorer', () => {
  test('o catálogo publicado marca exatamente as 10 skills da parada de mão', () => {
    const catalog = loadCatalog()
    expect(catalog.skills.filter((item) => item.publishable).map((item) => item.id).sort()).toEqual([...PARADA].sort())
    expect(catalog.skills.every((item) => typeof item.publishable === 'boolean' && Array.isArray(item.equipment))).toBe(true)
  })

  test('faixas do teste nas quatro trilhas, começando em 0', () => {
    const placements = Object.fromEntries(loadCatalog().tracks.filter((item) => item.placement).map((item) => [item.placement.question, item.placement.bands]))
    expect(Object.keys(placements).sort()).toEqual(['agachamentos', 'barras', 'flexoes', 'prancha'])
    expect(placements.barras.map((band) => [band.min, band.start])).toEqual([[0, 'dead-hang'], [1, 'barra'], [5, 'barra-10'], [10, 'barra-explosiva-elastico']])
  })

  test('recusa equipamento desconhecido e faixa fora de ordem ou de outra trilha', () => {
    expect(build({}, [skill('a', { equipment: ['trampolim'] })]).problems.join()).toMatch(/equipment/)
    expect(build({ placement: { question: 'flexoes', bands: [{ min: 0, start: 'a' }, { min: 0, start: 'b' }] } }).problems.join()).toMatch(/crescente/)
    expect(build({ placement: { question: 'flexoes', bands: [{ min: 1, start: 'a' }] } }).problems.join()).toMatch(/começa em 0/)
    expect(build({ placement: { question: 'saltos', bands: [{ min: 0, start: 'a' }] } }).problems.join()).toMatch(/question/)
    expect(build({ placement: { question: 'flexoes', bands: [{ min: 0, start: 'zz' }] } }).problems.join()).toMatch(/não existe/)
    expect(build({ placement: { question: 'flexoes', bands: [{ min: 0, start: 'a' }, { min: 5, start: 'b' }] } }).problems).toEqual([])
  })
})

describe('contexto das páginas', () => {
  test('endereços sem acento, todos sob /calistenia, botão para a rota do app', () => {
    const ctx = buildContext({ env: {} })
    expect(ctx.publishable).toHaveLength(10)
    for (const item of ctx.publishable) expect(ctx.skillPath(item.id)).toMatch(/^\/calistenia\/skill\/[a-z0-9-]+\/$/)
    expect(ctx.skillPath('barra')).toBeNull()
    expect(ctx.appSkillHref('parada-livre')).toBe('/skills/parada-livre')
    expect(ctx.measurement).toBeNull()
    expect(ctx.indexable).toBe(true)
    expect(buildContext({ env: { EXPLORER_PREVIA: '1' } }).indexable).toBe(false)
    const env = { VITE_FIREBASE_PROJECT_ID: 'p', VITE_FIREBASE_API_KEY: 'k' }
    expect(buildContext({ env }).measurement).toEqual({ projectId: 'p', apiKey: 'k' })
    expect(buildContext({ env: { ...env, EXPLORER_MEDICAO: 'desligada' } }).measurement).toBeNull()
    expect(buildContext({ env: { ...env, EXPLORER_PREVIA: '1' } }).measurement).toBeNull()
  })

  test('caminho da parada de mão em ordem de nível', () => {
    const ctx = buildContext({ env: {} })
    const path = ctx.prereqClosure('parada-livre')
    expect(path).toContain('parada-parede-barriga')
    const tiers = path.map((id) => ctx.skillsById.get(id).tier)
    expect(tiers).toEqual([...tiers].sort((a, b) => a - b))
  })

  test('escadas sempre com o pré-requisito antes da skill que depende dele', () => {
    const ctx = buildContext({ env: {} })
    for (const goal of [...ctx.site.goals.map((item) => item.skill), ctx.site.hub.goal]) {
      const ladder = [...ctx.prereqClosure(goal), goal]
      ladder.forEach((id, index) => {
        for (const prereq of ctx.skillsById.get(id).prereqs) {
          if (ladder.includes(prereq)) expect(ladder.indexOf(prereq), `${prereq} antes de ${id}`).toBeLessThan(index)
        }
      })
    }
    expect(ctx.prereqClosure('parada-livre').indexOf('flexao')).toBeLessThan(ctx.prereqClosure('parada-livre').indexOf('flexao-escapular'))
  })

  test('recusa skill publicável sem slug', () => {
    const site = loadSite()
    const slugs = { ...site.slugs }
    delete slugs['parada-livre']
    expect(() => buildContext({ site: { ...site, slugs }, env: {} })).toThrow(/sem slug/)
  })
})

describe('cartões de compartilhamento', () => {
  test('toda página de valor tem cartão 1200x630 gerado (scripts/explorer/og-cards.mjs)', () => {
    const ctx = buildContext({ env: {} })
    const keys = ['inicio', 'hub', 'teste', 'sobre', 'trilha-empurrar-para-cima', 'musculo-ombros', ...Object.values(ctx.site.slugs).map((slug) => `skill-${slug}`)]
    for (const key of keys) expect(ctx.ogCards.has(key), key).toBe(true)
  })
})
