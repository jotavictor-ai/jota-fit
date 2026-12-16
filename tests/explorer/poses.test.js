// Testes da frente POSES-A: formato/validação da pose, novos aparelhos, renderizador SVG, 96 skills no catálogo e PoseFigure.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { buildContext, loadCatalog } from '../../scripts/explorer/context.mjs'
import { POSE_STATES, renderPoseSvg } from '../../src/lib/pose/render.js'
import { POSE_CONTACTS, POSE_PROPS, POSE_VIEWS, validatePose } from '../../src/lib/pose/schema.js'
import { solvePose } from '../../src/lib/pose/kinematics.js'
import { PoseFigure } from '../../src/features/skills/PoseFigure.jsx'

const TARGET_38 = [
  // 24 skills da trilha empurrar-cima (10 publicáveis + 14 degraus da trilha)
  'flexao-ombro-frente',
  'flexao-escapular',
  'chute-parada',
  'parada-parede-costas',
  'parada-parede-barriga',
  'pike-inclinada',
  'pike-elastico',
  'flexao-pike',
  'pike-pes-elevados',
  'pike-pes-elevados-alto',
  'hspu-negativa-parede',
  'hspu-parede-costas',
  'hspu-parede-barriga',
  'parada-livre',
  'hspu-straddle-elastico-grosso',
  'hspu-straddle-elastico-medio',
  'hspu-straddle-elastico-fino',
  'hspu-straddle',
  'hspu-livre',
  'parada-livre-30',
  'press-handstand',
  'parada-um-braco',
  'parada-cabeca',
  'shoulder-stand',
  // 14 do teste de 1 minuto e metas
  'flexao-inclinada',
  'flexao',
  'flexao-diamante',
  'archer-flexao',
  'dead-hang',
  'barra',
  'barra-10',
  'barra-explosiva-elastico',
  'prancha',
  'hollow-body',
  'agachamento',
  'afundo',
  'muscle-up',
  'pistol',
]

const NEW_58 = [
  // empurrar-frente (23 novas; com as 4 anteriores fecha 27/27)
  'frog-stand',
  'elbow-lever',
  'apoio-paralela',
  'paralela',
  'paralela-peso',
  'flexao-um-braco-inclinada',
  'flexao-um-braco',
  'planche-lean',
  'pseudo-planche-flexao',
  'tuck-planche',
  'advanced-tuck-planche',
  'straddle-planche',
  'full-planche',
  'maltesa-lean',
  'maltesa-straddle',
  'maltesa',
  'maltesa-argolas',
  'skin-the-cat',
  'german-hang',
  'tuck-back-lever',
  'advanced-tuck-back-lever',
  'straddle-back-lever',
  'back-lever',
  // puxar-vertical (16 novas; com as 5 anteriores fecha 21/21)
  'barra-escapular',
  'barra-negativa',
  'barra-peso',
  'balanco-barra',
  'balanco-impulso',
  'barra-explosiva',
  'peito-acima-barra',
  'dip-barra-reta',
  'transicao-pendulo',
  'muscle-up-negativo',
  'muscle-up-limpo',
  'barra-l',
  'archer-barra',
  'barra-typewriter',
  'barra-um-braco-assistida',
  'barra-um-braco',
  // puxar-horizontal (12/12)
  'remada-inclinada',
  'remada-australiana',
  'remada-pes-elevados',
  'remada-arqueira',
  'remada-um-braco',
  'tuck-front-lever',
  'remada-front-lever-grupada',
  'advanced-tuck-front-lever',
  'one-leg-front-lever',
  'straddle-front-lever',
  'front-lever',
  'front-lever-remada',
  // bandeira (7/7)
  'clutch-flag',
  'bandeira-vertical',
  'bandeira-descida',
  'tuck-flag',
  'bandeira-uma-perna',
  'straddle-flag',
  'bandeira',
]

const TARGET_96 = [...TARGET_38, ...NEW_58]
const COMPLETE_TRACKS = [
  ['empurrar-cima', 24],
  ['empurrar-frente', 27],
  ['puxar-vertical', 21],
  ['puxar-horizontal', 12],
  ['bandeira', 7],
]

const basePose = (overrides = {}) => ({
  alt: 'Parada de mão livre vista de lado sobre as mãos no chão.',
  view: 'side',
  joints: {
    trunk: 180,
    spine: 0,
    neck: 14,
    scapula: 12,
    shoulder: 180,
    elbow: 0,
    wrist: 90,
    hip: 0,
    knee: 0,
    ankle: -54,
  },
  contact: ['maos'],
  props: [{ type: 'chao' }],
  ...overrides,
})

describe('schema da pose (validatePose)', () => {
  test('aceita pose válida com ângulos simples, pares esquerda/direita e todos os aparelhos', () => {
    expect(validatePose(basePose(), 'teste')).toEqual([])
    expect(POSE_VIEWS).toEqual(['side', 'front'])
    expect(POSE_PROPS).toEqual([
      'chao', 'parede', 'banco', 'barra', 'paralelas', 'elastico',
      'argolas', 'barra-baixa', 'poste', 'paralelas-baixas', 'carga',
    ])
    expect(POSE_CONTACTS).toContain('maos')

    const complex = basePose({
      facing: 'left',
      ground: 0.88,
      joints: {
        trunk: 10,
        spine: 4,
        neck: -6,
        shoulder: { left: -140, right: 20 },
        elbow: { left: 0, right: 15 },
        wrist: { left: 10, right: 10 },
        hip: { left: 90, right: 0 },
        knee: { left: 0, right: 90 },
        ankle: { left: -45, right: 10 },
      },
      contact: ['maos'],
      props: [
        { type: 'chao' },
        { type: 'parede', side: 'right', x: 0.8 },
        { type: 'banco', side: 'left', width: 0.25, height: 0.2 },
        { type: 'barra', y: 0.2, width: 0.7, support: 'elastico' },
        { type: 'paralelas', y: 0.56, width: 0.6, mode: 'rack', x: 0.52 },
        { type: 'elastico', from: 'paralelas', to: 'quadril', weight: 'grosso' },
      ],
    })
    expect(validatePose(complex, 'complexa')).toEqual([])

    const newProps = basePose({
      view: 'front',
      contact: ['maos'],
      props: [
        { type: 'chao' },
        { type: 'argolas', y: 0.54 },
        { type: 'barra-baixa', y: 0.52, width: 0.3 },
        { type: 'poste', side: 'left', x: 0.22 },
        { type: 'paralelas-baixas', width: 0.24, height: 0.09 },
        { type: 'carga', kind: 'anilha', drop: 0.14 },
      ],
    })
    expect(validatePose(newProps, 'novos-aparelhos')).toEqual([])
    expect(validatePose(basePose({ props: [{ type: 'carga', kind: 'colete' }] }), 'colete')).toEqual([])
  })

  test('recusa ângulo fora de faixa (incluindo dobra para o lado errado em joelho e cotovelo)', () => {
    const cases = [
      [{ elbow: -5 }, /elbow/],
      [{ elbow: 170 }, /elbow/],
      [{ knee: -10 }, /knee/],
      [{ knee: 165 }, /knee/],
      [{ trunk: 195 }, /trunk/],
      [{ shoulder: 220 }, /shoulder/],
      [{ hip: { left: 20, right: 180 } }, /hip\.right/],
      [{ ankle: Number.NaN }, /ankle/],
      [{ scapula: 40 }, /scapula/],
    ]
    for (const [patch, pattern] of cases) {
      const pose = basePose({ joints: { ...basePose().joints, ...patch } })
      const problems = validatePose(pose, 'teste')
      expect(problems.length, JSON.stringify(patch)).toBeGreaterThan(0)
      expect(problems.join(' | ')).toMatch(pattern)
    }
  })

  test('recusa campo desconhecido, falta de campo obrigatório e props/contact inválidos', () => {
    expect(validatePose(null, 'x').join()).toMatch(/objeto/)
    expect(validatePose(basePose({ extra: 1 }), 'x').join()).toMatch(/campo desconhecido "extra"/)
    expect(validatePose(basePose({ joints: { ...basePose().joints, ombro: 90 } }), 'x').join()).toMatch(/campo desconhecido "ombro"/)
    expect(validatePose(basePose({ joints: { ...basePose().joints, hip: { left: 0, right: 0, mid: 1 } } }), 'x').join()).toMatch(/campo desconhecido "mid"/)
    expect(validatePose(basePose({ alt: 'curto' }), 'x').join()).toMatch(/pose\.alt/)
    expect(validatePose(basePose({ view: 'top' }), 'x').join()).toMatch(/pose\.view/)
    expect(validatePose(basePose({ facing: 'up' }), 'x').join()).toMatch(/pose\.facing/)
    expect(validatePose(basePose({ ground: 0.1 }), 'x').join()).toMatch(/pose\.ground/)
    expect(validatePose(basePose({ contact: [] }), 'x').join()).toMatch(/pose\.contact/)
    expect(validatePose(basePose({ contact: ['maos', 'maos'] }), 'x').join()).toMatch(/repetir/)
    expect(validatePose(basePose({ contact: ['nariz'] }), 'x').join()).toMatch(/desconhecido "nariz"/)
    expect(validatePose(basePose({ props: [{ type: 'trampolim' }] }), 'x').join()).toMatch(/props\[0\]\.type/)
    expect(validatePose(basePose({ props: [{ type: 'parede', side: 'right', cor: 'ouro' }] }), 'x').join()).toMatch(/campo desconhecido "cor"/)
    expect(validatePose(basePose({ props: [{ type: 'elastico', from: 'chao', to: 'pes' }] }), 'x').join()).toMatch(/props\[0\]\.from/)
    expect(validatePose(basePose({ props: [{ type: 'elastico', from: 'barra', to: 'quadril', weight: 'extra' }] }), 'x').join()).toMatch(/props\[0\]\.weight/)
    expect(validatePose(basePose({ props: [{ type: 'paralelas', mode: 'argolas' }] }), 'x').join()).toMatch(/props\[0\]\.mode/)
    expect(validatePose(basePose({ props: [{ type: 'barra', support: 'pes' }] }), 'x').join()).toMatch(/props\[0\]\.support/)
    expect(validatePose(basePose({ props: [{ type: 'argolas', y: 0.95 }] }), 'x').join()).toMatch(/props\[0\]\.y/)
    expect(validatePose(basePose({ props: [{ type: 'barra-baixa', width: 0.99 }] }), 'x').join()).toMatch(/props\[0\]\.width/)
    expect(validatePose(basePose({ props: [{ type: 'poste', side: 'up' }] }), 'x').join()).toMatch(/props\[0\]\.side/)
    expect(validatePose(basePose({ props: [{ type: 'paralelas-baixas', height: 0.4 }] }), 'x').join()).toMatch(/props\[0\]\.height/)
    expect(validatePose(basePose({ props: [{ type: 'carga', kind: 'mochila' }] }), 'x').join()).toMatch(/props\[0\]\.kind/)
    expect(validatePose(basePose({ props: [{ type: 'carga', drop: 0.5 }] }), 'x').join()).toMatch(/props\[0\]\.drop/)
  })
})

describe('catálogo publicado: 96 poses válidas (38 originais + 58 novas de POSES-A)', () => {
  const catalog = loadCatalog()
  const byId = new Map(catalog.skills.map((skill) => [skill.id, skill]))

  test('todas as 96 skills obrigatórias (5 trilhas completas + teste de 1 minuto) possuem pose válida com alt limpo', () => {
    expect(TARGET_38).toHaveLength(38)
    expect(NEW_58).toHaveLength(58)
    expect(new Set(TARGET_96).size).toBe(96)
    expect(catalog.skills.filter((skill) => skill.pose !== null).length).toBeGreaterThanOrEqual(96)

    for (const id of TARGET_96) {
      const skill = byId.get(id)
      expect(skill, `skill ausente: ${id}`).toBeDefined()
      expect(skill.pose, `pose ausente: ${id}`).not.toBeNull()
      expect(validatePose(skill.pose, id), id).toEqual([])
      expect(skill.pose.alt.trim().length, `alt curto: ${id}`).toBeGreaterThanOrEqual(8)
      expect(skill.pose.alt, `travessão proibido no alt: ${id}`).not.toMatch(/[—–]/)
    }
    for (const [trackId, expectedCount] of COMPLETE_TRACKS) {
      const skills = catalog.skills.filter((skill) => skill.track === trackId)
      expect(skills, trackId).toHaveLength(expectedCount)
      expect(skills.every((skill) => skill.pose !== null), trackId).toBe(true)
    }
  })

  test('todas as 96 figuras usam o mesmo viewBox fixo, ficam abaixo de 4 kB, são determinísticas e sem NaN', () => {
    const viewBoxes = new Set()
    for (const id of TARGET_96) {
      const skill = byId.get(id)
      for (const state of POSE_STATES) {
        const opts = { state, title: skill.name, idSuffix: `-${id}-${state}` }
        const svg = renderPoseSvg(skill.pose, opts)
        expect(svg).toBeTypeOf('string')
        expect(svg).toBe(renderPoseSvg(skill.pose, opts))
        expect(svg).not.toMatch(/NaN|undefined|Infinity/)
        const bytes = Buffer.byteLength(svg, 'utf8')
        expect(bytes, `${id} (${state}): ${bytes} bytes`).toBeLessThan(4096)
        const vb = svg.match(/viewBox="([^"]+)"/)?.[1]
        expect(vb).toBe('0 0 240 240')
        viewBoxes.add(vb)
      }
    }
    expect(viewBoxes.size).toBe(1)
  })

  test('variações próximas (planche, maltesa, front lever, back lever, bandeira e cargas) geram SVGs distintos', () => {
    const families = [
      ['planche-lean', 'pseudo-planche-flexao', 'tuck-planche', 'advanced-tuck-planche', 'straddle-planche', 'full-planche'],
      ['maltesa-lean', 'maltesa-straddle', 'maltesa', 'maltesa-argolas'],
      ['tuck-front-lever', 'remada-front-lever-grupada', 'advanced-tuck-front-lever', 'one-leg-front-lever', 'straddle-front-lever', 'front-lever', 'front-lever-remada'],
      ['skin-the-cat', 'german-hang', 'tuck-back-lever', 'advanced-tuck-back-lever', 'straddle-back-lever', 'back-lever'],
      ['clutch-flag', 'bandeira-vertical', 'bandeira-descida', 'tuck-flag', 'bandeira-uma-perna', 'straddle-flag', 'bandeira'],
      ['paralela', 'paralela-peso'],
      ['barra', 'barra-10', 'barra-peso'],
      ['archer-barra', 'barra-typewriter', 'barra-um-braco-assistida', 'barra-um-braco'],
    ]
    for (const ids of families) {
      const svgs = ids.map((id) => renderPoseSvg(byId.get(id).pose, { state: 'disponivel', idSuffix: '-cmp' }))
      expect(new Set(svgs).size, ids.join(', ')).toBe(ids.length)
    }
    const flagSkills = catalog.skills.filter((skill) => skill.track === 'bandeira')
    expect(flagSkills.every((skill) => skill.pose.view === 'front')).toBe(true)
    expect(flagSkills.every((skill) => skill.pose.props.some((p) => p.type === 'poste'))).toBe(true)
  })

  test('HSPU aberto em déficit diferencia espessura do elástico (grosso > médio > fino) e versão sem elástico', () => {
    const strokeOf = (id) => {
      const svg = renderPoseSvg(byId.get(id).pose, { state: 'disponivel', idSuffix: `-${id}` })
      const matches = [...svg.matchAll(/stroke="var\(--jf-gold[^"]*" stroke-width="([0-9.]+)"/g)]
      return matches.map((m) => Number(m[1]))
    }
    const [grosso] = strokeOf('hspu-straddle-elastico-grosso')
    const [medio] = strokeOf('hspu-straddle-elastico-medio')
    const [fino] = strokeOf('hspu-straddle-elastico-fino')
    const sem = strokeOf('hspu-straddle')

    expect(grosso).toBeGreaterThan(medio)
    expect(medio).toBeGreaterThan(fino)
    expect(fino).toBeGreaterThan(0)
    expect(sem).toEqual([])
  })
})

describe('renderizador SVG (renderPoseSvg) e contexto', () => {
  test('devolve null sem pose e é determinístico para a mesma entrada', () => {
    expect(renderPoseSvg(null)).toBeNull()
    expect(renderPoseSvg(undefined)).toBeNull()

    const pose = basePose()
    const a = renderPoseSvg(pose, { state: 'conquistada', title: 'Parada livre', size: 160, idSuffix: '-1' })
    const b = renderPoseSvg(pose, { state: 'conquistada', title: 'Parada livre', size: 160, idSuffix: '-1' })
    expect(a).toBe(b)
    expect(a).toContain('width="160" height="160"')
  })

  test('inclui title e desc acessíveis com ids únicos e escape seguro', () => {
    const svg = renderPoseSvg(basePose(), { title: 'Parada <livre> & "firme"', idSuffix: '-card_1' })
    expect(svg).toContain('<title id="pose-t-card_1">Parada &lt;livre&gt; &amp; &quot;firme&quot;</title>')
    expect(svg).toContain('<desc id="pose-d-card_1">')
    expect(svg).toContain('aria-labelledby="pose-t-card_1 pose-d-card_1"')
  })

  test('os 4 estados mudam classe e cor usando tokens do tokens.css com fallback embutido', () => {
    const pose = basePose()
    const outputs = POSE_STATES.map((state) => renderPoseSvg(pose, { state, idSuffix: `-${state}` }))
    expect(new Set(outputs).size).toBe(4)

    for (const [index, state] of POSE_STATES.entries()) {
      expect(outputs[index]).toContain(`jf-pose--${state}`)
      expect(outputs[index]).toContain(`--jf-state-${state}`)
    }
    expect(outputs[3]).toContain('<linearGradient id="pose-g-conquistada"')
  })

  test('desenha paralelas e elástico sem coordenadas inválidas', () => {
    const pose = basePose({
      joints: { trunk: 6, spine: 0, neck: 0, shoulder: 6, elbow: 0, wrist: 10, hip: 90, knee: 0, ankle: -45 },
      contact: ['maos'],
      props: [{ type: 'paralelas', y: 0.56 }, { type: 'elastico', from: 'paralelas', to: 'quadril' }, { type: 'chao' }],
    })
    const solved = solvePose(pose)
    expect(solved.props.map((p) => p.type)).toEqual(['paralelas', 'elastico', 'chao'])
    const svg = renderPoseSvg(pose, { state: 'disponivel', idSuffix: '-par' })
    expect(svg).not.toMatch(/NaN|undefined/)
    expect(Buffer.byteLength(svg, 'utf8')).toBeLessThan(4096)
  })

  test('desenha os 5 novos aparelhos (argolas, barra-baixa, poste, paralelas-baixas, carga) e vista frontal abaixo de 4 kB', () => {
    const samples = [
      ['argolas', basePose({
        joints: { trunk: 90, spine: 0, neck: -14, shoulder: 22, elbow: 0, wrist: 0, hip: 0, knee: 0, ankle: -58 },
        contact: ['maos'],
        props: [{ type: 'argolas', y: 0.54 }, { type: 'chao' }],
      })],
      ['barra-baixa', basePose({
        joints: { trunk: -70, spine: 0, neck: 14, shoulder: -28, elbow: 105, wrist: 0, hip: 0, knee: 0, ankle: 10 },
        contact: ['maos', 'calcanhares'],
        props: [{ type: 'barra-baixa' }, { type: 'chao' }],
      })],
      ['paralelas-baixas', basePose({
        joints: { trunk: 90, spine: 0, neck: -16, shoulder: 26, elbow: 0, wrist: 0, hip: 0, knee: 0, ankle: -58 },
        contact: ['maos'],
        props: [{ type: 'paralelas-baixas' }, { type: 'chao' }],
      })],
      ['carga-anilha', basePose({
        joints: { trunk: 16, spine: 0, neck: -10, shoulder: -26, elbow: 96, wrist: 0, hip: 12, knee: 28, ankle: -40 },
        contact: ['maos'],
        props: [{ type: 'paralelas', y: 0.54 }, { type: 'carga', kind: 'anilha' }, { type: 'chao' }],
      })],
      ['carga-colete', basePose({
        joints: { trunk: 16, spine: 0, neck: -10, shoulder: -26, elbow: 96, wrist: 0, hip: 12, knee: 28, ankle: -40 },
        contact: ['maos'],
        props: [{ type: 'paralelas', y: 0.54 }, { type: 'carga', kind: 'colete' }, { type: 'chao' }],
      })],
      ['poste-frontal', basePose({
        alt: 'Bandeira humana de frente com o corpo horizontal saindo do poste vertical.',
        view: 'front',
        joints: { trunk: -90, spine: 0, neck: 0, shoulder: 140, elbow: 0, wrist: 0, hip: 0, knee: 0, ankle: -58 },
        contact: ['maos'],
        props: [{ type: 'poste', side: 'left' }, { type: 'chao' }],
      })],
    ]
    for (const [label, pose] of samples) {
      expect(validatePose(pose, label), label).toEqual([])
      for (const state of POSE_STATES) {
        const svg = renderPoseSvg(pose, { state, title: label, idSuffix: `-${label}-${state}` })
        expect(svg, label).not.toMatch(/NaN|undefined|Infinity/)
        expect(Buffer.byteLength(svg, 'utf8'), `${label}:${state}`).toBeLessThan(4096)
      }
    }
  })

  test('ctx.poseSvg funciona para as 96 skills e devolve null para id sem pose', () => {
    const ctx = buildContext({ env: {} })
    for (const id of TARGET_96) {
      const svg = ctx.poseSvg(id, { state: 'disponivel', size: 120, idSuffix: `-${id}` })
      expect(svg, id).toContain('<svg')
      expect(svg, id).toContain('<title')
    }
    expect(ctx.poseSvg('skill-inexistente')).toBeNull()
  })
})

describe('componente PoseFigure (pronto para o app)', () => {
  const catalog = loadCatalog()
  const handstand = catalog.skills.find((skill) => skill.id === 'parada-livre')
  const withoutPose = { id: 'sem-pose', name: 'Sem pose', pose: null }

  test('renderiza SVG com o estado certo, mapeia aguardando e devolve vazio sem pose', () => {
    const html = renderToStaticMarkup(createElement(PoseFigure, { skill: handstand, state: 'conquistada', size: 64, idSuffix: '-app' }))
    expect(html).toContain('data-pose-state="conquistada"')
    expect(html).toContain('jf-pose--conquistada')
    expect(html).toContain('width="64" height="64"')

    const waiting = renderToStaticMarkup(createElement(PoseFigure, { skill: handstand, state: 'aguardando', decorative: true }))
    expect(waiting).toContain('data-pose-state="em_progresso"')
    expect(waiting).toContain('aria-hidden="true"')

    expect(renderToStaticMarkup(createElement(PoseFigure, { skill: withoutPose, state: 'disponivel' }))).toBe('')
  })
})
