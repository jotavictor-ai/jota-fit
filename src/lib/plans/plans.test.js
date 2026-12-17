import { describe, expect, test } from 'vitest'
import rawExercises from '../../../public/catalog/exercises.v1.json'
import rawSkills from '../../../public/catalog/skills.v1.json'
import { TRAINING_BLOCKS } from '../program/blocks.js'
import { programProblem } from '../program/model.js'
import { indexCatalog } from '../skills/catalog.js'
import { READY_PLANS, buildPlanProgram } from './plans.js'
import { resolveBlockedDay, skillExerciseId, usesDynamicBlocks } from './resolve.js'
import { withTestStart } from '../skills/ladder.js'

const exercisesById = new Map(rawExercises.items.map((item) => [item.id, item]))
const skillsCatalog = indexCatalog(rawSkills)

describe('planos prontos', () => {
  test('oferece os 3 planos (3 dias, 4 dias e 5 a 6 dias)', () => {
    expect(READY_PLANS.map((plan) => [plan.id, plan.days.length])).toEqual([
      ['corpo-inteiro-3x', 3],
      ['superior-inferior-4x', 4],
      ['ppl-5-6x', 5],
    ])
  })

  test.each(READY_PLANS.map((plan) => [plan.id, plan]))('plano %s: ids reais no catálogo, 4 blocos por dia e faixas certas', (planId) => {
    let seq = 0
    const program = buildPlanProgram(planId, {
      exercisesById,
      skillsCatalog,
      skillProgress: { skills: {} },
      makeId: (prefix) => `${prefix}${++seq}`,
    })
    expect(programProblem(program)).toBeNull()
    expect(program.plan).toBe(planId)
    expect(program.plan.length).toBeLessThanOrEqual(40)

    for (const day of program.days) {
      expect(day.ladderTrack).toBeTruthy()
      const blocks = new Set(day.items.map((item) => item.block))
      expect(TRAINING_BLOCKS.every((id) => blocks.has(id))).toBe(true)

      for (const item of day.items) {
        expect(exercisesById.has(item.exerciseId)).toBe(true)
        if (item.block === 'forca') {
          expect(item.repMin).toBe(5)
          expect(item.repMax).toBe(8)
        }
        if (item.block === 'musculo') {
          expect(item.repMin).toBe(8)
          expect(item.repMax).toBe(12)
        }
      }
    }
  })

  test('Push usa empurrar-cima e empurrar-frente; Pull usa puxar-vertical e puxar-horizontal; Pernas usa agachamento', () => {
    const ppl = READY_PLANS.find((plan) => plan.id === 'ppl-5-6x')
    expect(ppl.days.map((day) => [day.split, day.ladderTrack])).toEqual([
      ['push', 'empurrar-cima'],
      ['pull', 'puxar-vertical'],
      ['legs', 'agachamento'],
      ['push', 'empurrar-frente'],
      ['pull', 'puxar-horizontal'],
    ])
    const fullBody = READY_PLANS.find((plan) => plan.id === 'corpo-inteiro-3x')
    expect(new Set(fullBody.days.map((day) => day.ladderTrack)).size).toBe(3)
  })

  test('resolveBlockedDay acompanha conquista na trilha de Skill e de Core sem sobrescrever troca manual', () => {
    const program = buildPlanProgram('ppl-5-6x', { exercisesById, skillsCatalog })
    const pushB = program.days.find((day) => day.ladderTrack === 'empurrar-frente')
    expect(usesDynamicBlocks(pushB)).toBe(true)

    const initial = resolveBlockedDay(pushB, skillsCatalog, { skills: {} }, exercisesById)
    expect(initial.openingSkillId).toBe('flexao-inclinada')
    expect(initial.items[0]).toMatchObject({ block: 'skill', skillId: 'flexao-inclinada' })
    expect(initial.items.at(-1)).toMatchObject({ block: 'core', skillId: 'prancha' })

    const progressed = resolveBlockedDay(
      pushB,
      skillsCatalog,
      { skills: { 'flexao-inclinada': { status: 'conquistada' }, prancha: { status: 'conquistada' } } },
      exercisesById,
    )
    expect(progressed.openingSkillId).toBe('flexao')
    expect(progressed.items[0]).toMatchObject({ block: 'skill', skillId: 'flexao', exerciseId: 'push-up' })
    expect(progressed.items.at(-1)).toMatchObject({ block: 'core', skillId: 'prancha-lateral' })

    const customized = {
      ...pushB,
      items: pushB.items.map((item, i) => (i === 0 ? { ...item, exerciseId: 'barbell-bench-press' } : item)),
    }
    const kept = resolveBlockedDay(customized, skillsCatalog, { skills: { 'flexao-inclinada': { status: 'conquistada' } } }, exercisesById)
    expect(kept.items[0].exerciseId).toBe('barbell-bench-press')
  })

  test('resolveBlockedDay não altera dias sem block (programa antigo ou do personal)', () => {
    const legacy = { id: 'd1', name: 'Treino A', focus: '', items: [{ id: 'i1', exerciseId: 'barbell-bench-press' }] }
    expect(usesDynamicBlocks(legacy)).toBe(false)
    expect(resolveBlockedDay(legacy, skillsCatalog, { skills: {} }, exercisesById)).toBe(legacy)
  })
})

describe('plano pronto e teste de 1 minuto', () => {
  test('o bloco Skill e o Core nascem no degrau apontado pelo teste, sem gravar conquista', () => {
    const nth = (track, n) => skillsCatalog.skills.filter((skill) => skill.track === track && !skill.variantOf)[n].id
    const start = { 'empurrar-frente': nth('empurrar-frente', 3), 'puxar-vertical': nth('puxar-vertical', 3), core: nth('core', 2) }
    const build = (skillProgress) => buildPlanProgram('corpo-inteiro-3x', { exercisesById, skillsCatalog, skillProgress, makeId: (p) => `${p}x` })
    const progress = { skills: {} }
    const tested = build(withTestStart(progress, start))
    const plain = build(progress)
    const ex = (id) => skillExerciseId(skillsCatalog.byId.get(id))
    const exIds = (program, block) => program.days.map((day) => day.items.find((item) => item.block === block)?.exerciseId)
    expect(exIds(tested, 'skill').slice(0, 2)).toEqual([ex(start['empurrar-frente']), ex(start['puxar-vertical'])])
    expect(exIds(tested, 'core')[0]).toBe(ex(start.core))
    expect(exIds(plain, 'skill').slice(0, 2)).toEqual([ex(nth('empurrar-frente', 0)), ex(nth('puxar-vertical', 0))])
    expect(exIds(tested, 'skill')[0]).not.toBe(exIds(plain, 'skill')[0])
    expect(progress).toEqual({ skills: {} })
  })
})
