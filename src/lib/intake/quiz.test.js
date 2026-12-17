import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { OUTPUT } from '../../../scripts/skills-sources.mjs'
import { calculatePlacement } from '../explorer/placement.js'
import { indexCatalog } from '../skills/catalog.js'
import {
  INTAKE_QUIZ_GOALS,
  QUIZ_GOAL_STEP,
  QUIZ_QUESTION_STEPS,
  QUIZ_RESULT_STEP,
  buildFlowSteps,
  buildQuizRecord,
  clearQuizDraft,
  computeIntakePlacement,
  firstOpenFlowStep,
  nextFlowStep,
  previousFlowStep,
  readQuizDraft,
  resolveSavedPlacement,
  saveQuizDraft,
  suggestQuizGoal,
} from './quiz.js'

const catalog = indexCatalog(JSON.parse(readFileSync(OUTPUT, 'utf8')))

function memoryStorage() {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    keys: () => [...map.keys()],
  }
}

describe('paridade com placement.js (5 conjuntos de respostas)', () => {
  const CASES = [
    {
      name: 'iniciante absoluto (tudo zero)',
      answers: { flexoes: 0, barras: 0, prancha: 0, agachamentos: 0 },
      goalKey: 'barra',
    },
    {
      name: 'base em construção (limites inferiores de faixa)',
      answers: { flexoes: 5, barras: 1, prancha: 30, agachamentos: 29 },
      goalKey: 'parada-de-mao',
    },
    {
      name: 'intermediário equilibrado',
      answers: { flexoes: 15, barras: 5, prancha: 60, agachamentos: 30 },
      goalKey: 'parada-de-mao',
    },
    {
      name: 'forte em empurrar/pernas, zero barra',
      answers: { flexoes: 28, barras: 0, prancha: 95, agachamentos: 50 },
      goalKey: 'pistol',
    },
    {
      name: 'avançado no topo das faixas',
      answers: { flexoes: 40, barras: 12, prancha: 120, agachamentos: 80 },
      goalKey: 'muscle-up',
    },
  ]

  for (const item of CASES) {
    test(`mesmo resultado do placement.js: ${item.name}`, () => {
      const expected = calculatePlacement(catalog, item.answers, {
        goals: INTAKE_QUIZ_GOALS,
        goalKey: item.goalKey,
      })
      const actual = computeIntakePlacement(catalog, item.answers, { goalKey: item.goalKey })

      expect(actual.ok).toBe(true)
      expect(actual.start).toEqual(expected.start)
      expect(actual.answers).toEqual(expected.answers)
      expect(actual.done).toEqual(expected.done)
      expect(actual.remaining).toEqual(expected.remaining)
      expect(actual.destination).toBe(expected.destination)
      expect(actual.goalReached).toBe(expected.goalReached)
      expect(actual.goal.key).toBe(expected.goal.key)

      const record = buildQuizRecord(actual, { at: '2026-12-17T22:00:00.000Z' })
      expect(record).toEqual({
        goal: item.goalKey,
        start: expected.start,
        answers: expected.answers,
        at: '2026-12-17T22:00:00.000Z',
      })
    })
  }
})

describe('fluxo do cadastro: fazer o teste, pular e quem já tem quiz', () => {
  test('sem quiz prévio, entra logo após objetivo e experiência', () => {
    const steps = buildFlowSteps({ hasExistingQuiz: false, quizSkipped: false })
    expect(steps.slice(0, 8)).toEqual([
      'objetivo',
      'experiencia',
      ...QUIZ_QUESTION_STEPS,
      QUIZ_GOAL_STEP,
      QUIZ_RESULT_STEP,
    ])
    expect(nextFlowStep('experiencia', steps)).toBe('teste_flexoes')
    expect(nextFlowStep(QUIZ_RESULT_STEP, steps)).toBe('dias')
    expect(previousFlowStep('dias', steps)).toBe(QUIZ_RESULT_STEP)
  })

  test('pular o teste remove todas as telas do teste e segue direto para dias', () => {
    const steps = buildFlowSteps({ hasExistingQuiz: false, quizSkipped: true })
    expect(steps).not.toContain('teste_flexoes')
    expect(steps).not.toContain(QUIZ_GOAL_STEP)
    expect(steps).not.toContain(QUIZ_RESULT_STEP)
    expect(nextFlowStep('experiencia', steps)).toBe('dias')
    expect(previousFlowStep('dias', steps)).toBe('experiencia')
    expect(
      firstOpenFlowStep({ goal: 'forca', experience: 'iniciante' }, { answers: {}, goal: null, skipped: true, confirmed: false }),
    ).toBe('dias')
  })

  test('quem já tem quiz (teste público) pula as 4 perguntas + meta e vê o resultado que já tem', () => {
    const steps = buildFlowSteps({ hasExistingQuiz: true, quizSkipped: false })
    expect(steps).not.toContain('teste_flexoes')
    expect(steps).not.toContain('teste_barras')
    expect(steps).not.toContain('teste_prancha')
    expect(steps).not.toContain('teste_agachamentos')
    expect(steps).not.toContain(QUIZ_GOAL_STEP)
    expect(steps).toContain(QUIZ_RESULT_STEP)
    expect(nextFlowStep('experiencia', steps)).toBe(QUIZ_RESULT_STEP)
    expect(previousFlowStep(QUIZ_RESULT_STEP, steps)).toBe('experiencia')
    expect(
      firstOpenFlowStep({ goal: 'calistenia', experience: 'intermediario' }, {}, { hasExistingQuiz: true }),
    ).toBe(QUIZ_RESULT_STEP)
  })

  test('resolveSavedPlacement preserva degraus ajustados para baixo no teste público', () => {
    // Respondeu 15 flexões (normalmente flexao-diamante), mas desceu 1 degrau para flexao na página pública.
    const savedQuiz = {
      goal: 'parada-de-mao',
      start: {
        'empurrar-frente': 'flexao',
        'puxar-vertical': 'barra-10',
        core: 'hollow-body',
        agachamento: 'afundo',
      },
      answers: { flexoes: 15, barras: 6, prancha: 65, agachamentos: 35 },
      at: '2026-12-16T15:00:00.000Z',
    }
    const resolved = resolveSavedPlacement(catalog, savedQuiz)
    expect(resolved.ok).toBe(true)
    expect(resolved.start['empurrar-frente']).toBe('flexao')
    expect(resolved.tracks.find((item) => item.trackId === 'empurrar-frente').skill.id).toBe('flexao')
    expect(resolved.tracks.find((item) => item.trackId === 'puxar-vertical').skill.id).toBe('barra-10')
  })
})

describe('meta sugerida e rascunho local do teste', () => {
  test('sugere meta coerente com as barras (0 -> barra, 10+ -> muscle-up, demais -> parada-de-mao)', () => {
    expect(suggestQuizGoal({ barras: 0 })).toBe('barra')
    expect(suggestQuizGoal({ barras: 4 })).toBe('parada-de-mao')
    expect(suggestQuizGoal({ barras: 10 })).toBe('muscle-up')
    expect(suggestQuizGoal({})).toBe('parada-de-mao')
  })

  test('guarda rascunho por uid com prefixo jotafit: e limpa ao concluir', () => {
    const storage = memoryStorage()
    saveQuizDraft(storage, 'ana', { answers: { flexoes: 12, barras: 3 }, goal: 'parada-de-mao', skipped: false, confirmed: false })
    expect(storage.keys().every((key) => key.startsWith('jotafit:'))).toBe(true)
    expect(readQuizDraft(storage, 'ana')).toEqual({
      answers: { flexoes: 12, barras: 3 },
      goal: 'parada-de-mao',
      skipped: false,
      confirmed: false,
    })
    expect(readQuizDraft(storage, 'beto')).toEqual({ answers: {}, goal: null, skipped: false, confirmed: false })
    clearQuizDraft(storage, 'ana')
    expect(readQuizDraft(storage, 'ana')).toEqual({ answers: {}, goal: null, skipped: false, confirmed: false })
  })
})
