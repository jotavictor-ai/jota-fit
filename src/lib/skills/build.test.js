import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { OUTPUT, readExerciseIds, readSkillSources, serialize } from '../../../scripts/skills-sources.mjs'
import { buildSkillsCatalog, findCycle } from './build.js'
import { indexCatalog } from './catalog.js'
import { XP_BY_TIER, deriveStates, recommendNext } from './model.js'

const EXERCISES = new Set(['pull-up', 'push-up', 'lean-planche'])

const track = (overrides = {}) => ({ id: 'base', name: 'Base', short: 'Base', description: 'Fundamentos.', order: 1, icon: 'base', tone: '41 92% 58%', ...overrides })

function skill(id, overrides = {}) {
  return {
    id,
    name: id,
    tier: 1,
    prereqs: [],
    kind: 'hold',
    target: { sets: 3, value: 10 },
    criterion: '3 × 10 s limpos',
    cues: ['Dica um.', 'Dica dois.', 'Dica três.'],
    commonErrors: ['Erro um.', 'Erro dois.'],
    progressions: [{ exercise: 'pull-up' }, { text: 'Versão mais fácil' }],
    muscles: { primary: ['upper-back'], secondary: ['biceps'] },
    ...overrides,
  }
}

const source = (skills, trackOverrides) => ({ file: 'base.yaml', track: track(trackOverrides), skills })
const build = (sources) => buildSkillsCatalog(Array.isArray(sources) ? sources : [sources], EXERCISES)
const problemsOf = (sources) => build(sources).problems

describe('build do catálogo: formato', () => {
  test('fonte válida: sem problema, XP pelo tier, review com a nota, ordem das trilhas', () => {
    const { catalog, problems } = build([
      { file: 'b.yaml', track: track({ id: 'puxada', order: 2, icon: 'puxada' }), skills: [skill('barra-10', { tier: 4, prereqs: ['barra'] })] },
      source([skill('barra', { tier: 3 }), skill('dead-hang', { review: true, reviewNote: 'Conferir o tempo.' })]),
    ])
    expect(problems).toEqual([])
    expect(catalog.tracks.map((item) => item.id)).toEqual(['base', 'puxada'])
    expect(catalog.skills.map((item) => item.id)).toEqual(['barra', 'dead-hang', 'barra-10'])
    expect(catalog.skills.map((item) => item.xp)).toEqual([35, 10, 50])
    expect(catalog.skills[1]).toMatchObject({ review: true, reviewNote: 'Conferir o tempo.', track: 'base' })
    expect(catalog.skills[0]).not.toHaveProperty('review')
    expect(catalog.count).toBe(3)
  })

  test('campos obrigatórios, desconhecidos, kind, meta, listas e textos', () => {
    const cases = [
      [skill('a', { kind: 'segurar' }), 'kind'],
      [skill('a', { target: { sets: 0, value: 10 } }), 'séries da meta'],
      [skill('a', { target: { sets: 3, value: 700 } }), 'valor da meta'],
      [skill('a', { kind: 'reps', target: { sets: 3, value: 150 } }), 'valor da meta'],
      [skill('a', { target: { sets: 3, value: 10, lados: 2 } }), 'meta com campo desconhecido'],
      [skill('a', { cues: ['Só uma.', 'Duas.'] }), 'dicas'],
      [skill('a', { commonErrors: ['Um só.'] }), 'erros comuns'],
      [skill('a', { criterion: '' }), 'critério'],
      [skill('a', { progressions: [] }), 'progressões'],
      [skill('a', { progressions: [{ video: 'x' }] }), 'progressão é'],
      [skill('a', { foto: 'x.jpg' }), 'campo desconhecido "foto"'],
      [skill('A b'), 'id inválido'],
      [skill('a', { tier: 11 }), 'tier é um número'],
      [skill('a', { review: true }), 'reviewNote'],
      [skill('a', { reviewNote: 'Sem review.' }), 'reviewNote sem review'],
    ]
    for (const [bad, message] of cases) {
      const problems = problemsOf(source([skill('raiz'), bad]))
      expect(problems.some((problem) => problem.includes(message)), `${message}: ${problems.join(' | ')}`).toBe(true)
    }
    const missing = skill('a')
    delete missing.criterion
    expect(problemsOf(source([skill('raiz'), missing]))).toContain('base.yaml: a: falta "criterion"')
  })

  test('exercício fora do catálogo e músculo fora do mapa', () => {
    expect(problemsOf(source([skill('a', { progressions: [{ exercise: 'supino-voador' }] })]))).toContain(
      'base.yaml: a: exercício "supino-voador" não existe no catálogo de exercícios',
    )
    expect(problemsOf(source([skill('a', { muscles: { primary: ['lats'], secondary: [] } })]))).toContain('base.yaml: a: músculo "lats" não existe no mapa muscular')
    expect(problemsOf(source([skill('a', { muscles: { primary: ['biceps'], secondary: ['biceps'] } })]))).toContain('base.yaml: a: músculo principal repetido nos secundários')
  })

  test('XP coerente com o tier: o build calcula; valor escrito à mão diferente é erro', () => {
    for (let tier = 2; tier <= 10; tier += 1) expect(XP_BY_TIER[tier]).toBeGreaterThan(XP_BY_TIER[tier - 1])
    expect(problemsOf(source([skill('a', { xp: 35 })]))).toContain('base.yaml: a: XP 35 não bate com o tier 1 (10); apague o xp e o build calcula')
    expect(problemsOf(source([skill('a', { xp: 10 })]))).toEqual([])
  })

  test('trilha: ícone desenhado, tom na família do ouro (sem laranja nem teal), nome curto', () => {
    expect(problemsOf(source([skill('a')], { icon: 'estrela' })).some((problem) => problem.includes('ícone "estrela"'))).toBe(true)
    for (const tone of ['180 60% 45%', '24 90% 55%', 'ouro', '41 92% 58']) {
      expect(problemsOf(source([skill('a')], { tone })).some((problem) => problem.includes('família do ouro')), tone).toBe(true)
    }
    expect(problemsOf(source([skill('a')], { short: 'Equilíbrio e invertidos' })).some((problem) => problem.includes('nome curto'))).toBe(true)
  })
})

describe('build do catálogo: grafo', () => {
  test('pré-requisito que não existe, dela mesma, repetido ou mais difícil que a skill', () => {
    expect(problemsOf(source([skill('a', { prereqs: ['b'] })]))).toContain('base.yaml: a: pré-requisito "b" não existe')
    expect(problemsOf(source([skill('raiz'), skill('a', { prereqs: ['a'] })]))).toContain('base.yaml: a: é pré-requisito dela mesma')
    expect(problemsOf(source([skill('raiz'), skill('a', { prereqs: ['raiz', 'raiz'] })]))).toContain('base.yaml: a: pré-requisito repetido')
    expect(problemsOf(source([skill('raiz', { tier: 5 }), skill('a', { tier: 2, prereqs: ['raiz'] })]))).toContain(
      'base.yaml: a: pré-requisito "raiz" (tier 5) é mais difícil que ela (tier 2)',
    )
  })

  test('ciclo: o caminho do ciclo aparece no problema', () => {
    const skills = [skill('raiz'), skill('a', { prereqs: ['c'] }), skill('b', { prereqs: ['a'] }), skill('c', { prereqs: ['b'] })]
    expect(findCycle(skills)).toEqual(['a', 'c', 'b', 'a'])
    expect(problemsOf(source(skills))).toContain('ciclo nos pré-requisitos: a → c → b → a')
    expect(findCycle([skill('raiz'), skill('a', { prereqs: ['raiz'] })])).toBeNull()
  })

  test('id repetido (mesmo em trilhas diferentes) e trilha repetida', () => {
    const other = { file: 'p.yaml', track: track({ id: 'puxada', order: 2, icon: 'puxada' }), skills: [skill('raiz')] }
    expect(problemsOf([source([skill('raiz')]), other])).toContain('skill repetida: raiz')
    expect(problemsOf([source([skill('raiz')]), { ...other, track: track({ order: 2 }), skills: [skill('b')] }])).toContain('trilha repetida: base')
  })

  test('toda trilha começa cedo (entrada até o tier 4) e o catálogo tem por onde começar do zero', () => {
    const hard = { file: 'p.yaml', track: track({ id: 'planche', order: 2, icon: 'planche' }), skills: [skill('full', { tier: 10, prereqs: ['raiz'] })] }
    expect(problemsOf([source([skill('raiz')]), hard])).toContain('trilha planche: nenhuma skill de entrada até o tier 4')
    expect(problemsOf(source([skill('a', { prereqs: ['b'] }), skill('b', { prereqs: ['a'] })]))).toContain('nenhuma skill começa do zero (todas têm pré-requisito)')
  })
})

describe('catálogo publicado (content/skills → public/catalog/skills.v1.json)', () => {
  const sources = readSkillSources()
  const { catalog, problems } = buildSkillsCatalog(sources, readExerciseIds())

  test('as fontes passam em todas as conferências', () => {
    expect(problems).toEqual([])
  })

  test('o JSON publicado está em dia com as fontes (senão: npm run skills)', () => {
    expect(readFileSync(OUTPUT, 'utf8')).toBe(serialize(catalog))
  })

  test('de 60 a 100 skills, 9 trilhas, todas com skill de entrada e caminho até o tier mais alto', () => {
    expect(catalog.skills.length).toBeGreaterThanOrEqual(60)
    expect(catalog.skills.length).toBeLessThanOrEqual(100)
    expect(catalog.tracks).toHaveLength(9)
    const byId = new Map(catalog.skills.map((item) => [item.id, item]))
    for (const item of catalog.skills) {
      for (const id of item.prereqs) expect(byId.has(id), `${item.id} → ${id}`).toBe(true)
      expect(item.xp).toBe(XP_BY_TIER[item.tier])
    }
    expect(findCycle(catalog.skills)).toBeNull()
    // Tudo alcançável do zero: conquistando na ordem dos tiers, toda skill acaba disponível.
    const done = new Set()
    for (const item of [...catalog.skills].sort((a, b) => a.tier - b.tier)) {
      expect(item.prereqs.every((id) => done.has(id)), item.id).toBe(true)
      done.add(item.id)
    }
  })

  test('quem começa do zero recebe uma skill de tier 1 da primeira trilha', () => {
    const index = indexCatalog(catalog)
    const next = recommendNext(index, deriveStates(index, { skills: {} }))
    expect(next.track).toBe(index.tracks[0].id)
    expect(next.tier).toBe(1)
  })

  test('itens discutíveis marcados para o João revisar, com a nota do que revisar', () => {
    const review = catalog.skills.filter((item) => item.review)
    expect(review.length).toBeGreaterThan(0)
    for (const item of review) expect(item.reviewNote.length).toBeGreaterThan(10)
  })
})
