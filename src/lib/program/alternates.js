import { createDraft, createItem } from './model.js'

export const ALTERNATE_PREFIX = 'alt_'
export const ALTERNATES_PATH = '/treino?aba=alternativos'
export const UPPER_PRESET = 'superiores'
export const UPPER_PRESET_PROGRAM_ID = 'alt_superiores_completo'

export function newAlternateProgramId(id) {
  return ALTERNATE_PREFIX + id
}

export function isAlternateProgram(id) {
  return typeof id === 'string' && /^alt_[A-Za-z0-9_-]+$/.test(id)
}

// Namespaced programs stay inactive and are discovered separately from the main plan.
export function workoutPath(screen, { dayId, programId }) {
  const base = '/treino/' + screen + '/' + encodeURIComponent(dayId)
  return isAlternateProgram(programId) ? base + '?alternativo=' + encodeURIComponent(programId) : base
}

export function alternatePreset(library) {
  const pull = library?.byId.get('barra-fixa-explosiva')
  const push = [...(library?.byId.values() ?? [])].find((exercise) =>
    exercise.name === 'HSPU em déficit (step) com carga adicional' && exercise.tracking === 'weight_reps')
  if (!pull || !push) return null
  const draft = createDraft()
  const name = 'Superiores completo'
  const items = [pull, push].map((exercise) => ({ ...createItem(exercise), sets: 5, repMin: 3, repMax: 5, restSec: 180 }))
  items[1].note = 'Straddle na barra, amplitude do step.'
  return { ...draft, name, days: [{ ...draft.days[0], name, focus: 'Puxada explosiva e força de empurrar', items }] }
}
