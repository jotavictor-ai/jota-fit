// Exercício próprio (fora do catálogo), sem Firebase: testado em exercise-model.test.js.
// Mesma forma do item do catálogo + custom: true (as regras validam essas chaves).
import { GROUPS, focusFor, placeForEquipment, viewFor } from './catalog/muscles.js'
import { capitalize } from './catalog/text.js'
import { cleanText } from './program/model.js'

export const OWN_NAME_MAX = 80

// Músculos pelo grupo escolhido (o card do grupo já diz quais são).
export function buildOwnExercise({ name, group, equipment, tracking, steps }) {
  const config = GROUPS.find((item) => item.name === group)
  // Cardio e calistenia não têm um músculo-alvo: o desenho do grupo vai apagado (como no card da biblioteca).
  const broad = group === 'Cardio' || group === 'Calistenia e skills'
  const primary = broad ? [] : (config?.muscles.slice(0, 1) ?? [])
  const secondary = broad ? [...(config?.soft ?? config?.muscles ?? [])] : []
  return {
    name: capitalize(cleanText(name)).slice(0, OWN_NAME_MAX),
    nameEn: null,
    aliases: [],
    group,
    primary,
    secondary,
    view: viewFor(primary, secondary),
    focus: focusFor(primary, secondary),
    equipment,
    place: placeForEquipment(equipment),
    tracking,
    steps: String(steps ?? '')
      .split('\n')
      .map(cleanText)
      .filter(Boolean)
      .slice(0, 20),
    custom: true,
  }
}

export function validateOwnExercise({ name }) {
  const clean = cleanText(name)
  if (clean.length < 2) return 'Dê um nome ao exercício.'
  if (clean.length > OWN_NAME_MAX) return `Nome: até ${OWN_NAME_MAX} caracteres.`
  return null
}
