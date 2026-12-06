import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { OUTPUT, readExerciseIds, readSkillSources, serialize } from '../../../scripts/skills-sources.mjs'
import { buildSkillsCatalog as buildV2 } from '../catalog/skills.js'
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
  const { catalog, problems } = buildV2(sources, readExerciseIds())

  test('as fontes passam em todas as conferências', () => {
    expect(problems).toEqual([])
  })

  test('o JSON publicado está em dia com as fontes (senão: npm run skills)', () => {
    expect(readFileSync(OUTPUT, 'utf8')).toBe(serialize(catalog))
  })

  test('as 130 skills estão nas 10 trilhas do desenho, na ordem da seção 3', () => {
    expect(catalog.version).toBe(2)
    expect(catalog.count).toBe(130)
    expect(catalog.tracks.map(({ id, group, focus }) => [id, group, focus, catalog.skills.filter((s) => s.track === id).length])).toEqual([
      ['empurrar-cima', 'push', true, 24], ['empurrar-frente', 'push', false, 27],
      ['puxar-vertical', 'pull', true, 21], ['puxar-horizontal', 'pull', false, 12],
      ['bandeira', 'push-pull', false, 7], ['agachamento', 'legs', false, 8],
      ['flexao-perna', 'legs', false, 5], ['extensao-perna', 'legs', false, 4],
      ['core', 'transversal', false, 12], ['mobilidade', 'transversal', false, 10],
    ])
    expect(findCycle(catalog.skills)).toBeNull()
    const done = new Set()
    while (done.size < catalog.count) {
      const open = catalog.skills.filter((s) => !done.has(s.id) && s.prereqs.every((id) => done.has(id)))
      expect(open.length, 'degraus alcançáveis a partir das entradas').toBeGreaterThan(0)
      for (const s of open) {
        expect(s.xp).toBe(XP_BY_TIER[s.tier])
        done.add(s.id)
      }
    }
  })

  test('quem começa do zero recebe uma skill disponível de nível 1', () => {
    const index = indexCatalog(catalog)
    const next = recommendNext(index, deriveStates(index, { skills: {} }))
    expect(next.track).toBe('empurrar-frente')
    expect(next.tier).toBe(1)
    expect(next.prereqs).toEqual([])
  })

  test('preserva as decisões do João no catálogo publicado', () => {
    const marcadas = (campo) => catalog.skills.filter((s) => s[campo]).map((s) => s.id)
    expect(marcadas('boss')).toEqual(['full-planche', 'maltesa', 'front-lever'])
    expect(marcadas('entry')).toEqual(['frog-stand', 'elbow-lever', 'l-sit'])
    expect(marcadas('foundation')).toEqual(['paralela-peso', 'barra-peso'])
    expect(marcadas('consequence')).toEqual(['straddle-back-lever', 'back-lever', 'bandeira'])
    expect(marcadas('variantOf')).toEqual(['maltesa-argolas'])
    expect(marcadas('techCheck')).toEqual(['muscle-up-limpo'])
    const { byId } = indexCatalog(catalog)
    expect(byId.get('maltesa-argolas').variantOf).toBe('maltesa')
    expect(byId.get('muscle-up-limpo').techCheck).toEqual(['Sem chute de perna.', 'Os cotovelos passam juntos.'])
    for (const s of catalog.skills) {
      expect(s.progressions.some((step) => step.exercise), s.id).toBe(true)
    }
  })

  test('loops da Athena: 26 skills com vídeo e pôster que existem, barra no mapa muscular até a gravação do João', () => {
    const comLoop = catalog.skills.filter((s) => s.media.loop)
    expect(comLoop).toHaveLength(26)
    for (const s of catalog.skills) {
      if (!s.media.loop) {
        expect(s.media, s.id).toEqual({ loop: null, poster: null })
        continue
      }
      expect(s.media, s.id).toEqual({ loop: `media/skills/${s.id}.mp4`, poster: `media/skills/${s.id}.jpg` })
      for (const file of [s.media.loop, s.media.poster]) expect(existsSync(`public/${file}`), file).toBe(true)
    }
    // Reprovados por física no QA da Athena; o João grava de verdade. Até lá, sem mídia.
    const barra = ['barra-explosiva-elastico', 'barra-explosiva', 'peito-acima-barra', 'transicao-pendulo', 'muscle-up-limpo', 'muscle-up', 'barra-peso']
    const { byId } = indexCatalog(catalog)
    for (const id of barra) expect(byId.get(id).media, id).toEqual({ loop: null, poster: null })
  })

  test('a montagem dos quatro HSPUs abertos acompanha a espessura do elástico e o déficit', () => {
    const { byId } = indexCatalog(catalog)
    for (const faixa of ['grosso', 'medio', 'fino', null]) {
      const id = faixa ? `hspu-straddle-elastico-${faixa}` : 'hspu-straddle'
      const skill = byId.get(id)
      const execucao = skill.cues.join(' ')
      expect(skill.name).toMatch(/aberto em déficit/)
      expect(skill.criterion).toMatch(/déficit/)
      for (const detalhe of ['estrutura do agachamento', 'barras verticais', 'mãos no chão', 'atrás', 'pés abertos', 'step']) {
        expect(execucao, id).toContain(detalhe)
      }
      if (faixa) {
        for (const detalhe of [faixa === 'medio' ? 'médio' : faixa, 'cintura', 'embaixo da barriga']) expect(execucao, id).toContain(detalhe)
      } else {
        expect(execucao).toContain('sem elástico')
        expect(execucao).not.toContain('cintura')
      }
    }
  })
})
