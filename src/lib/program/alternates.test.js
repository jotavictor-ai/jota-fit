import { describe, expect, it } from 'vitest'
import { alternatePreset, isAlternateProgram, newAlternateProgramId, workoutPath } from './alternates.js'
import { createSession } from '../training/session.js'

const exercises = new Map([
  ['barra-fixa-explosiva', { id: 'barra-fixa-explosiva', name: 'Barra fixa explosiva', tracking: 'reps' }],
  ['fixture-hspu', { id: 'fixture-hspu', name: 'HSPU em déficit (step) com carga adicional', tracking: 'weight_reps', custom: true }],
])

describe('treinos alternativos', () => {
  it('reserves a separate inactive identifier namespace and preserves existing routes', () => {
    const id = newAlternateProgramId('mock-id')
    expect(isAlternateProgram(id)).toBe(true)
    expect(isAlternateProgram('praxis_main')).toBe(false)
    expect(workoutPath('sessao', { programId: id, dayId: 'd123' })).toBe('/treino/sessao/d123?alternativo=alt_mock-id')
    expect(workoutPath('dia', { programId: 'praxis_main', dayId: 'd123' })).toBe('/treino/dia/d123')
  })

  it('builds a reusable template from the signed-in owner library, not completed series', () => {
    const draft = alternatePreset({ byId: exercises })
    expect(draft.name).toBe('Superiores completo')
    expect(draft.days[0].name).toBe(draft.name)
    expect(draft.days[0].items.map(({ exerciseId, sets }) => ({ exerciseId, sets }))).toEqual([
      { exerciseId: 'barra-fixa-explosiva', sets: 5 }, { exerciseId: 'fixture-hspu', sets: 5 },
    ])
    const session = createSession({ program: { ...draft, id: 'alt_mock' }, day: draft.days[0], date: '2026-11-23', now: 1000 })
    expect(session).toMatchObject({ status: 'active', programId: 'alt_mock', dayName: 'Superiores completo' })
    expect(session.exercises.flatMap(item => item.sets).every(set => !set.done)).toBe(true)
  })

  it('does not silently replace the deficit variant', () => {
    expect(alternatePreset({ byId: new Map([['barra-fixa-explosiva', exercises.get('barra-fixa-explosiva')]]) })).toBeNull()
  })
})
