// Testes do teste de 1 minuto: faixas nos limites exatos, entradas inválidas, metas, descer degrau e carga da página.
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { buildContext } from '../../scripts/explorer/context.mjs'
import { render as renderQuizPage } from '../../scripts/explorer/pages/quiz.mjs'
import {
  ANSWER_LIMITS,
  buildQuizPayload,
  calculatePlacement,
  parseAnswer,
  resetTrackStepDown,
  stepDownTrack,
} from '../../src/lib/explorer/placement.js'

const ctx = buildContext({ env: {} })
const goals = ctx.site.goals
const base = { flexoes: 0, barras: 0, prancha: 0, agachamentos: 0 }

describe('faixas do teste nos limites do catálogo', () => {
  test.each([
    [0, 'flexao-inclinada'],
    [4, 'flexao-inclinada'],
    [5, 'flexao'],
    [14, 'flexao'],
    [15, 'flexao-diamante'],
    [24, 'flexao-diamante'],
    [25, 'archer-flexao'],
    [200, 'archer-flexao'],
  ])('flexões=%i → %s', (flexoes, expected) => {
    const result = calculatePlacement(ctx.catalog, { ...base, flexoes }, { goals, goalKey: 'parada-de-mao' })
    expect(result.ok).toBe(true)
    expect(result.start['empurrar-frente']).toBe(expected)
  })

  test.each([
    [0, 'dead-hang'],
    [1, 'barra'],
    [4, 'barra'],
    [5, 'barra-10'],
    [9, 'barra-10'],
    [10, 'barra-explosiva-elastico'],
    [100, 'barra-explosiva-elastico'],
  ])('barras=%i → %s', (barras, expected) => {
    const result = calculatePlacement(ctx.catalog, { ...base, barras }, { goals, goalKey: 'barra' })
    expect(result.ok).toBe(true)
    expect(result.start['puxar-vertical']).toBe(expected)
  })

  test.each([
    [0, 'prancha'],
    [59, 'prancha'],
    [60, 'hollow-body'],
    [1800, 'hollow-body'],
  ])('prancha=%i s → %s', (prancha, expected) => {
    const result = calculatePlacement(ctx.catalog, { ...base, prancha }, { goals, goalKey: 'parada-de-mao' })
    expect(result.ok).toBe(true)
    expect(result.start.core).toBe(expected)
  })

  test.each([
    [0, 'agachamento'],
    [29, 'agachamento'],
    [30, 'afundo'],
    [500, 'afundo'],
  ])('agachamentos=%i → %s', (agachamentos, expected) => {
    const result = calculatePlacement(ctx.catalog, { ...base, agachamentos }, { goals, goalKey: 'pistol' })
    expect(result.ok).toBe(true)
    expect(result.start.agachamento).toBe(expected)
  })
})

describe('entradas inválidas com teto e mensagem clara', () => {
  test.each([
    ['vazio string', ''],
    ['só espaços', '   '],
    ['null', null],
    ['undefined', undefined],
  ])('rejeita vazio (%s)', (_label, raw) => {
    const parsed = parseAnswer('flexoes', raw)
    expect(parsed.ok).toBe(false)
    expect(parsed.error).toMatch(/Digite um número/i)
  })

  test.each([
    ['negativo numérico', -1],
    ['negativo texto', '-5'],
    ['negativo grande', '-999'],
  ])('rejeita negativo (%s)', (_label, raw) => {
    const parsed = parseAnswer('barras', raw)
    expect(parsed.ok).toBe(false)
    expect(parsed.error).toMatch(/positivo|0/i)
  })

  test.each([
    ['texto', 'dez'],
    ['misto', '10x'],
    ['notação científica', '1e3'],
    ['decimal ponto', 12.5],
    ['decimal vírgula', '12,5'],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['booleano', true],
  ])('rejeita formato inválido (%s)', (_label, raw) => {
    const parsed = parseAnswer('prancha', raw)
    expect(parsed.ok).toBe(false)
    expect(parsed.error.length).toBeGreaterThan(5)
  })

  test.each([
    ['flexoes', ANSWER_LIMITS.flexoes + 1],
    ['barras', ANSWER_LIMITS.barras + 1],
    ['prancha', ANSWER_LIMITS.prancha + 1],
    ['agachamentos', ANSWER_LIMITS.agachamentos + 1],
    ['flexoes', '99999'],
  ])('rejeita número absurdo acima do teto (%s=%s)', (question, raw) => {
    const parsed = parseAnswer(question, raw)
    expect(parsed.ok).toBe(false)
    expect(parsed.error).toContain(String(ANSWER_LIMITS[question]))
  })

  test('calculatePlacement devolve erros por pergunta quando há entrada inválida', () => {
    const result = calculatePlacement(ctx.catalog, { flexoes: '-2', barras: '', prancha: 'abc', agachamentos: 9999 }, { goals })
    expect(result.ok).toBe(false)
    expect(Object.keys(result.errors).sort()).toEqual(['agachamentos', 'barras', 'flexoes', 'prancha'])
  })

  test('aceita strings inteiras válidas com espaços nas pontas', () => {
    const result = calculatePlacement(ctx.catalog, { flexoes: ' 8 ', barras: '0', prancha: '40', agachamentos: '20' }, { goals, goalKey: 'parada-de-mao' })
    expect(result.ok).toBe(true)
    expect(result.answers).toEqual({ flexoes: 8, barras: 0, prancha: 40, agachamentos: 20 })
  })
})

describe('metas, degraus que faltam e destino do botão', () => {
  test('zerado em tudo: conta completa de cada meta em ordem de nível', () => {
    const expectations = [
      ['barra', 6, 'dead-hang'],
      ['parada-de-mao', 9, 'flexao-inclinada'],
      ['muscle-up', 21, 'flexao-inclinada'],
      ['pistol', 5, 'agachamento'],
    ]
    for (const [goalKey, count, first] of expectations) {
      const result = calculatePlacement(ctx.catalog, base, { goals, goalKey })
      expect(result.ok).toBe(true)
      expect(result.done).toEqual([])
      expect(result.remaining).toHaveLength(count)
      expect(result.remaining[0]).toBe(first)
      expect(result.remaining.at(-1)).toBe(goals.find((item) => item.key === goalKey).skill)
      expect(result.destination).toBe(first)
      expect(result.goalReached).toBe(false)
      const tiers = result.remaining.map((id) => ctx.skillsById.get(id).tier)
      expect(tiers).toEqual([...tiers].sort((a, b) => a - b))
    }
  })

  test('perfil do roteiro E2E (8 flexões, 0 barras, 40 s prancha, 20 agachamentos) → parada de mão', () => {
    const result = calculatePlacement(ctx.catalog, { flexoes: 8, barras: 0, prancha: 40, agachamentos: 20 }, { goals, goalKey: 'parada-de-mao' })
    expect(result.ok).toBe(true)
    expect(result.start).toEqual({
      'empurrar-frente': 'flexao',
      'puxar-vertical': 'dead-hang',
      core: 'prancha',
      agachamento: 'agachamento',
    })
    // prereqClosure('flexao') inclui flexao-inclinada e prancha
    expect(result.done).toEqual(ctx.prereqClosure('flexao'))
    // A flexão vem antes da flexão escapular: é pré-requisito dela (empate de nível não inverte; QA A.N.A.).
    expect(result.remaining).toEqual([
      'flexao',
      'flexao-escapular',
      'flexao-ombro-frente',
      'chute-parada',
      'parada-parede-costas',
      'parada-parede-barriga',
      'parada-livre',
    ])
    expect(result.destination).toBe('flexao')
  })

  test('15 flexões marca flexão como feita e reduz parada de mão para 6 degraus', () => {
    const result = calculatePlacement(ctx.catalog, { flexoes: 15, barras: 0, prancha: 60, agachamentos: 0 }, { goals, goalKey: 'parada-de-mao' })
    expect(result.done).toContain('flexao')
    expect(result.remaining).not.toContain('flexao')
    expect(result.remaining).toHaveLength(6)
    expect(result.destination).toBe('flexao-escapular')
  })

  test('barra: 1 barra já elimina pré-requisitos e falta só a própria barra; 5 barras já passou da meta', () => {
    const one = calculatePlacement(ctx.catalog, { ...base, barras: 1 }, { goals, goalKey: 'barra' })
    expect(one.remaining).toEqual(['barra'])
    expect(one.destination).toBe('barra')
    expect(one.goalReached).toBe(false)

    const five = calculatePlacement(ctx.catalog, { ...base, barras: 5 }, { goals, goalKey: 'barra' })
    expect(five.remaining).toEqual([])
    expect(five.goalReached).toBe(true)
    expect(five.destination).toBe('barra-10')
  })

  test('muscle-up com 15 flexões e 10 barras remove os pré-requisitos já cobertos pelas 4 trilhas', () => {
    const result = calculatePlacement(ctx.catalog, { flexoes: 15, barras: 10, prancha: 60, agachamentos: 30 }, { goals, goalKey: 'muscle-up' })
    expect(result.done).toContain('flexao')
    expect(result.done).toContain('barra')
    expect(result.remaining).not.toContain('barra')
    expect(result.remaining).not.toContain('flexao')
    expect(result.remaining.at(-1)).toBe('muscle-up')
    expect(result.destination).toBe(result.remaining[0])
  })

  test('pistol com 30 agachamentos elimina agachamento e aponta para afundo', () => {
    const result = calculatePlacement(ctx.catalog, { ...base, agachamentos: 30 }, { goals, goalKey: 'pistol' })
    expect(result.remaining).toEqual(['afundo', 'agachamento-bulgaro', 'pistol-assistido', 'pistol'])
    expect(result.destination).toBe('afundo')
  })

  test('descer um degrau numa trilha volta para a faixa anterior e recalcula feitos e destino', () => {
    const initial = calculatePlacement(ctx.catalog, { flexoes: 25, barras: 5, prancha: 60, agachamentos: 30 }, { goals, goalKey: 'parada-de-mao' })
    expect(initial.start['empurrar-frente']).toBe('archer-flexao')
    expect(initial.remaining).toHaveLength(6)

    let stepsDown = stepDownTrack({}, 'empurrar-frente', 3)
    const down1 = calculatePlacement(ctx.catalog, { flexoes: 25, barras: 5, prancha: 60, agachamentos: 30 }, { goals, goalKey: 'parada-de-mao', stepsDown })
    expect(down1.start['empurrar-frente']).toBe('flexao-diamante')

    stepsDown = stepDownTrack(stepsDown, 'empurrar-frente', 3)
    const down2 = calculatePlacement(ctx.catalog, { flexoes: 25, barras: 5, prancha: 60, agachamentos: 30 }, { goals, goalKey: 'parada-de-mao', stepsDown })
    expect(down2.start['empurrar-frente']).toBe('flexao')
    expect(down2.remaining).toContain('flexao')
    expect(down2.remaining).toHaveLength(7)

    stepsDown = stepDownTrack(stepsDown, 'empurrar-frente', 3)
    const down3 = calculatePlacement(ctx.catalog, { flexoes: 25, barras: 5, prancha: 60, agachamentos: 30 }, { goals, goalKey: 'parada-de-mao', stepsDown })
    expect(down3.start['empurrar-frente']).toBe('flexao-inclinada')
    expect(down3.tracks.find((item) => item.trackId === 'empurrar-frente').canStepDown).toBe(false)
    expect(down3.destination).toBe('flexao-inclinada')

    const restored = calculatePlacement(ctx.catalog, { flexoes: 25, barras: 5, prancha: 60, agachamentos: 30 }, {
      goals,
      goalKey: 'parada-de-mao',
      stepsDown: resetTrackStepDown(stepsDown, 'empurrar-frente'),
    })
    expect(restored.start['empurrar-frente']).toBe('archer-flexao')
  })

  test('subconjunto embutido no HTML (buildQuizPayload) produz o mesmo cálculo que o catálogo inteiro', () => {
    const payload = buildQuizPayload(ctx)
    const samples = [
      { flexoes: 0, barras: 0, prancha: 0, agachamentos: 0 },
      { flexoes: 8, barras: 0, prancha: 40, agachamentos: 20 },
      { flexoes: 25, barras: 10, prancha: 90, agachamentos: 40 },
    ]
    for (const answers of samples) {
      for (const goal of goals) {
        const full = calculatePlacement(ctx.catalog, answers, { goals, goalKey: goal.key })
        const slim = calculatePlacement(payload, answers, { goals: payload.goals, goalKey: goal.key })
        expect(slim.start).toEqual(full.start)
        expect(slim.done).toEqual(full.done)
        expect(slim.remaining).toEqual(full.remaining)
        expect(slim.destination).toBe(full.destination)
        expect(slim.goalReached).toBe(full.goalReached)
      }
    }
  })
})

describe('página estática do teste (quiz.mjs e quiz.css)', () => {
  test('respeita o contrato de página sem main/header/footer, sem travessão e com aviso sem JS', () => {
    const pages = renderQuizPage(ctx)
    expect(pages).toHaveLength(1)
    const [page] = pages
    expect(page.path).toBe('/calistenia/descubra-seu-degrau/')
    expect(page.pageKey).toBe('teste')
    expect(page.scripts).toEqual(['track', 'quiz'])
    expect(page.body).not.toMatch(/<(main|header|footer)\b/i)
    expect(page.body).not.toMatch(/[—–]/)
    expect(page.body).toContain('data-quiz-nojs')
    expect(page.body).toContain('JavaScript')
    expect(page.body).toContain('data-cta')
    expect(page.body).toContain('Começar do meu degrau no Jota Fit')
  })

  test('pré-renderiza figuras de pose em <template data-pose> quando ctx.poseSvg devolve SVG', () => {
    const mockCtx = {
      ...ctx,
      poseSvg: (id, opts) => (id === 'flexao' || id === 'flexao-escapular'
        ? `<svg data-mock-pose="${id}" data-state="${opts.state}"></svg>`
        : null),
    }
    const [page] = renderQuizPage(mockCtx)
    expect(page.body).toContain('<template data-pose="flexao"><svg data-mock-pose="flexao" data-state="disponivel"></svg></template>')
    expect(page.body).toContain('<template data-pose="flexao-escapular"><svg data-mock-pose="flexao-escapular" data-state="disponivel"></svg></template>')
    expect(page.body).not.toContain('<template data-pose="prancha">')
  })

  test('CSS do teste não usa travessão, transition: all nem scale(0)', () => {
    const css = readFileSync(new URL('../../scripts/explorer/styles/quiz.css', import.meta.url), 'utf8')
    expect(css).not.toMatch(/[—–]/)
    expect(css).not.toMatch(/transition\s*:\s*all\b/)
    expect(css).not.toMatch(/scale\(\s*0\s*\)/)
  })
})
