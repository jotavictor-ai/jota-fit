import { describe, expect, test } from 'vitest'
import rawExercises from '../../../public/catalog/exercises.v1.json'
import rawSkills from '../../../public/catalog/skills.v1.json'
import { buildPlanProgram } from '../plans/plans.js'
import { indexCatalog } from '../skills/catalog.js'
import { addAttempt } from '../skills/model.js'
import { principalBlockExerciseIds, todayBlockSteps } from './block-steps.js'

const exercisesById = new Map(rawExercises.items.map((item) => [item.id, item]))
const catalog = indexCatalog(rawSkills)

describe('próximos passos por bloco no Hoje', () => {
  test('programa sem blocos devolve null e zero ids extras', () => {
    const legacyDay = {
      id: 'd1',
      name: 'Treino A',
      items: [{ id: 'i1', exerciseId: 'barbell-bench-press', ex: { name: 'Supino reto com barra', tracking: 'weight_reps' }, sets: 3, repMin: 8, repMax: 10 }],
    }
    expect(principalBlockExerciseIds(legacyDay)).toEqual([])
    expect(todayBlockSteps({ day: legacyDay, skillsView: { catalog, progress: { skills: {} } } })).toBeNull()
  })

  test('dia em 4 blocos mostra critério e quanto falta em Skill/Core e regra de carga em Força/Músculo', () => {
    const program = buildPlanProgram('ppl-5-6x', { exercisesById, skillsCatalog: catalog })
    const pushA = program.days[0]
    expect(principalBlockExerciseIds(pushA)).toEqual(['barbell-bench-press', 'dumbbell-lateral-raise'])

    const skill = catalog.byId.get('flexao-ombro-frente')
    const core = catalog.byId.get('prancha')
    const progress = {
      skills: {
        'flexao-ombro-frente': addAttempt(skill, null, { date: '2026-12-10', value: 5, sets: 3 }),
        prancha: addAttempt(core, null, { date: '2026-12-10', value: 45, sets: 1 }),
      },
    }

    const steps = todayBlockSteps({
      day: pushA,
      skillsView: { catalog, progress },
      exerciseStatsById: {
        'barbell-bench-press': { last: { sets: [{ type: 'work', weightKg: 60, reps: 7 }, { type: 'work', weightKg: 60, reps: 7 }, { type: 'work', weightKg: 60, reps: 6 }] } },
        'dumbbell-lateral-raise': {
          last: {
            sets: [
              { type: 'work', weightKg: 10, reps: 12 },
              { type: 'work', weightKg: 10, reps: 12 },
              { type: 'work', weightKg: 10, reps: 12 },
            ],
          },
        },
      },
    })

    expect(steps.map((s) => s.id)).toEqual(['skill', 'forca', 'musculo', 'core'])
    expect(steps[0]).toMatchObject({
      subject: 'Flexão com o corpo à frente',
      rule: '3 × 8 limpas libera o próximo',
      to: '/skills/flexao-ombro-frente',
    })
    expect(steps[0].status).toContain('faltam 3 por série')

    expect(steps[1]).toMatchObject({
      subject: 'Supino reto com barra',
      rule: 'Bateu 8 em todas: sobe a carga',
      highlight: false,
    })
    expect(steps[1].status).toContain('60 kg')

    expect(steps[2]).toMatchObject({
      subject: 'Elevação lateral com halteres',
      rule: 'Sobe a carga para 12,5 kg',
      highlight: true,
    })

    expect(steps[3]).toMatchObject({
      subject: 'Prancha',
      rule: '60 s limpos libera o próximo',
      to: '/skills/prancha',
    })
    expect(steps[3].status).toContain('faltam 15 s')
  })
})
