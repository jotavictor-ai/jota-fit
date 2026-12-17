import { blockAt, createItem } from '../program/model.js'
import { isAchieved } from './model.js'

// A ordem do arquivo é a da escadinha do João. O nível pode diminuir entre dois degraus.
// Degrau atual da trilha: o primeiro não conquistado. Se o teste de 1 minuto apontou um degrau mais adiante
// (progress.start[trilha], só nas visões de leitura, nunca gravado), começa por ele. Nada vira conquista.
export function currentStep(catalog, trackId, progress) {
  const skills = progress?.skills ?? {}
  const base = catalog.skills.find((skill) =>
    skill.track === trackId && !skill.variantOf && !isAchieved(skills[skill.id])) ?? null
  const startId = progress?.start?.[trackId]
  if (!base || !startId || startId === base.id) return base
  const startIndex = catalog.skills.findIndex((skill) => skill.id === startId)
  const start = catalog.skills[startIndex]
  if (!start || start.track !== trackId || start.variantOf || isAchieved(skills[start.id])) return base
  return startIndex > catalog.skills.indexOf(base) ? start : base
}

// Visão de leitura do progresso com o degrau de início do teste (users/{uid}/explorer/entrada).
// Não use o resultado para gravar: `start` não existe no documento de progresso.
export function withTestStart(progress, start) {
  if (!progress || !start || typeof start !== 'object') return progress
  return { ...progress, start }
}

export function usesLadderDay(day) {
  return day?.split === 'push' || day?.split === 'pull' || (day?.split === 'legs' && Boolean(day.ladderTrack))
}

// O dia salvo pode ter só a trilha. Os exercícios dela são conhecidos ao começar.
export function hasPlannedExercises(day) {
  return Boolean(day?.items?.length) || usesLadderDay(day)
}

export function openingTrack(tracks, split, choice) {
  if (split === 'legs') return tracks.find((track) => track.group === split && track.id === choice)
  return tracks.find((track) => track.group === split && track.focus)
}

// O último exercício de uma progressão é o movimento praticado nesse degrau (content/skills/LEIA-ME).
function exerciseIdOf(skill) {
  return skill?.progressions.findLast((step) => step.exercise)?.exercise
}

function itemFor(skill, library, role) {
  if (!skill) return null
  const exercise = library.get(exerciseIdOf(skill))
  if (!exercise) throw new Error(`O exercício de ${skill.name} não está no catálogo. Abra o treino de novo.`)
  const item = createItem({ ...exercise, name: skill.name }, () => `${role}-${skill.id}`)
  const { sets, value } = skill.target
  const target = skill.kind === 'hold' ? { durationSec: value } : { repMin: value, repMax: value }
  return { ...item, ...target, sets, skillId: skill.id }
}

// O core prescrito vai para o fim com o bi-set inteiro e com a carga, o descanso e as séries do programa.
function splitCore(items, coreIds) {
  const middle = []
  const core = []
  for (let index = 0; index < items.length;) {
    const [, end] = blockAt(items, index)
    const block = items.slice(index, end + 1)
    const hasCore = block.some((item) => item.ex.group === 'Abdômen' || coreIds.has(item.exerciseId))
    const destination = hasCore ? core : middle
    destination.push(...block)
    index = end + 1
  }
  return { middle, core }
}

export function resolveLadderDay(day, catalog, progress, library) {
  if (!usesLadderDay(day)) return day
  const track = day.ladderTrack && openingTrack(catalog.tracks, day.split, day.ladderTrack)
  const step = track ? currentStep(catalog, track.id, progress) : null
  let first = itemFor(step, library, 'degrau')
  let prescribed = day.items
  // Se o movimento já está prescrito sozinho, leve a prescrição ao topo. Bi-sets ficam juntos.
  if (first) {
    const index = prescribed.findIndex((item) => !item.groupId && item.exerciseId === first.exerciseId)
    if (index >= 0) {
      const item = prescribed[index]
      first = { ...item, ex: { ...item.ex, name: step.name }, skillId: step.id }
      prescribed = prescribed.filter((_, i) => i !== index)
    }
  }
  const head = first ? [first] : []
  if (day.split === 'legs') return { ...day, openingSkillId: step?.id, items: [...head, ...prescribed] }
  const coreIds = new Set(catalog.skills.filter((skill) => skill.track === 'core').map(exerciseIdOf))
  const { middle, core } = splitCore(prescribed, coreIds)
  if (day.split === 'pull') {
    const bar = catalog.byId.get('barra')
    if (bar && ![...head, ...prescribed].some((item) => item.exerciseId === exerciseIdOf(bar))) {
      middle.push(itemFor(bar, library, 'barra'))
    }
  }
  if (!core.length) {
    const coreStep = currentStep(catalog, 'core', progress) ?? catalog.byId.get('prancha')
    if (coreStep) core.push(itemFor(coreStep, library, 'core'))
  }
  return { ...day, openingSkillId: step?.id, items: [...head, ...middle, ...core] }
}
