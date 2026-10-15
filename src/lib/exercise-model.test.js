import { describe, expect, test } from 'vitest'
import { buildOwnExercise, validateOwnExercise } from './exercise-model.js'

// As chaves que firestore.rules aceita em users/{uid}/exercises (fora createdAt/updatedAt, do servidor).
const RULE_KEYS = ['aliases', 'custom', 'equipment', 'focus', 'group', 'name', 'nameEn', 'place', 'primary', 'secondary', 'steps', 'tracking', 'view']

describe('exercício próprio', () => {
  test('mesma forma do item do catálogo, com custom e nome com maiúscula', () => {
    const exercise = buildOwnExercise({
      name: '  remada   máquina hammer ',
      group: 'Costas',
      equipment: 'Máquina',
      tracking: 'weight_reps',
      steps: 'Peito no apoio\n\n  puxe até o umbigo  ',
    })
    expect(Object.keys(exercise).sort()).toEqual(RULE_KEYS)
    expect(exercise).toMatchObject({
      name: 'Remada máquina hammer',
      nameEn: null,
      group: 'Costas',
      primary: ['upper-back'],
      secondary: [],
      view: 'posterior',
      focus: 'upper',
      place: 'academia',
      custom: true,
      steps: ['Peito no apoio', 'puxe até o umbigo'],
    })
  })

  test('músculo pelo grupo; em casa quando o equipamento permite', () => {
    expect(buildOwnExercise({ name: 'Ponte', group: 'Glúteos', equipment: 'Peso corporal', tracking: 'reps' })).toMatchObject({
      primary: ['gluteal'],
      view: 'posterior',
      focus: 'lower',
      place: 'ambos',
    })
    expect(buildOwnExercise({ name: 'Gêmeos', group: 'Panturrilha', equipment: 'Máquina', tracking: 'reps' }).primary).toEqual(['calves'])
  })

  test('cardio e calistenia: sem músculo-alvo, o desenho do grupo apagado', () => {
    const run = buildOwnExercise({ name: 'Corrida na rua', group: 'Cardio', equipment: 'Peso corporal', tracking: 'distance' })
    expect(run.primary).toEqual([])
    expect(run.secondary).toEqual(['quadriceps', 'hamstring', 'calves'])
    expect(run.focus).toBe('lower')
    const skill = buildOwnExercise({ name: 'Tuck planche', group: 'Calistenia e skills', equipment: 'Paralelas', tracking: 'duration' })
    expect(skill.primary).toEqual([])
    expect(skill.secondary.length).toBeGreaterThan(0)
  })

  test('nome obrigatório, até 80', () => {
    expect(validateOwnExercise({ name: ' a ' })).toMatch(/nome/)
    expect(validateOwnExercise({ name: 'x'.repeat(81) })).toMatch(/80/)
    expect(validateOwnExercise({ name: 'Remada' })).toBeNull()
  })
})
