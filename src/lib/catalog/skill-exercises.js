// Os movimentos da árvore entram depois de a Praxis receber seus ids definitivos.
// A execução e as regiões do mapa vêm do nó indicado no manifesto de exercícios.
import { EQUIPMENT, GROUP_NAMES, MUSCLES, PLACES, focusFor, placeForEquipment, viewFor } from './muscles.js'

const fields = ['id', 'skill', 'name', 'group', 'equipment', 'place', 'steps']
const validText = (value) => typeof value === 'string' && value.trim().length > 0

export function appendSkillExercises(base, additions, nodes) {
  const bySkill = new Map(nodes.map((skill) => [skill.id, skill]))
  const ids = new Set(base.map((item) => item.id))
  const items = [...base]
  for (const row of additions) {
    const id = row?.id
    const fail = (message) => { throw new Error(`content/exercises/arvore.yaml: ${id ?? '(sem id)'}: ${message}`) }
    if (!validText(id) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) fail('id de exercício inválido')
    if (ids.has(id)) fail('id repetido no catálogo de exercícios')
    for (const key of Object.keys(row)) if (!fields.includes(key)) fail(`campo desconhecido "${key}"`)
    const key = row.skill ?? id
    const skill = bySkill.get(key)
    if (!skill) fail(`a skill "${key}" não existe`)
    const { primary, secondary = [] } = skill.muscles ?? {}
    if (!Array.isArray(primary) || !primary.length || !Array.isArray(secondary) || ![...primary, ...secondary].every((m) => MUSCLES.includes(m))) {
      fail('a skill precisa de músculos válidos do mapa muscular')
    }
    const name = row.name ?? skill.namePt ?? skill.name
    const group = row.group ?? 'Calistenia e skills'
    const equipment = row.equipment
    const place = row.place ?? placeForEquipment(equipment)
    const steps = row.steps ?? skill.cues
    if (!validText(name)) fail('nome de exercício vazio')
    if (!EQUIPMENT.includes(equipment) || !GROUP_NAMES.includes(group) || !Object.hasOwn(PLACES, place)) fail('equipamento, grupo ou local fora do catálogo')
    if (!Array.isArray(steps) || !steps.length || !steps.every(validText)) fail('passos de execução inválidos')
    if (!['hold', 'reps'].includes(skill.kind)) fail('o registro precisa ser por tempo ou repetições')

    items.push({
      id, name, nameEn: null, aliases: skill.namePt && skill.name !== name && !row.name ? [skill.name] : [],
      group, primary, secondary, view: viewFor(primary, secondary), focus: focusFor(primary, secondary),
      equipment, place, tracking: skill.kind === 'hold' ? 'duration' : 'reps', steps, stepsLang: 'pt',
    })
    ids.add(id)
  }
  return items
}
