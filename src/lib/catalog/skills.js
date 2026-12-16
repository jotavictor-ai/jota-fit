// Os campos comuns às duas versões (meta, grafo, progressões, músculos e XP)
// passam pelo mesmo validador. Os metadados da v2 ficam ligados a seus ids.
import { buildSkillsCatalog as buildBaseCatalog } from '../skills/build.js'
import { validatePose } from '../pose/schema.js'

const groups = ['push', 'pull', 'legs', 'push-pull', 'transversal']
// Explorer (páginas públicas /calistenia): equipamento do filtro e perguntas do teste de 1 minuto.
export const EQUIPMENT = ['chao', 'parede', 'banco', 'barra-fixa', 'paralelas', 'argolas', 'elastico']
export const PLACEMENT_QUESTIONS = ['flexoes', 'barras', 'prancha', 'agachamentos']
const sourcesOfSkill = ['joao', 'pesquisa', 'catalogo']
const isText = (value) => typeof value === 'string' && value.trim().length > 0
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

function readSkill(node, at, problems) {
  const { boss = false, entry = false, foundation = false, consequence = false, variantOf, joaoRef, source, techCheck, media = { loop: null, poster: null }, publishable = false, equipment = [], pose = null, ...base } = node
  const flags = { boss, entry, foundation, consequence, publishable }
  if (!Array.isArray(equipment) || new Set(equipment).size !== equipment.length || equipment.some((item) => !EQUIPMENT.includes(item))) {
    problems.push(`${at}: equipment é uma lista sem repetição de ${EQUIPMENT.join(', ')}`)
  }
  if (pose !== null) problems.push(...validatePose(pose, at))
  for (const [field, value] of Object.entries(flags)) {
    if (typeof value !== 'boolean') problems.push(`${at}: ${field} precisa ser verdadeiro ou falso`)
  }
  if (!sourcesOfSkill.includes(source)) problems.push(`${at}: origem (source) deve ser joao, pesquisa ou catalogo`)
  if (joaoRef !== undefined && !isText(joaoRef)) problems.push(`${at}: joaoRef precisa ser um relato em texto`)
  if (techCheck !== undefined && !(Array.isArray(techCheck) && techCheck.length >= 1 && techCheck.length <= 6 && techCheck.every(isText))) {
    problems.push(`${at}: techCheck precisa de 1 a 6 textos de técnica`)
  }
  if (!isRecord(media) || Object.keys(media).length !== 2 || !['loop', 'poster'].every((key) => Object.hasOwn(media, key) && (media[key] === null || isText(media[key])))) {
    problems.push(`${at}: media precisa de loop e poster, cada um com um caminho ou null`)
  }
  if (!Array.isArray(base.prereqs)) problems.push(`${at}: prereqs precisa ser uma lista de ids`)
  if (!Array.isArray(base.muscles?.primary) || (base.muscles.secondary !== undefined && !Array.isArray(base.muscles.secondary))) {
    problems.push(`${at}: músculos principais e secundários precisam ser listas`)
  }
  if (Array.isArray(base.progressions) && base.progressions.some((step) => isRecord(step) && Object.values(step).some((value) => !isText(value)))) {
    problems.push(`${at}: cada progressão precisa do id de um exercício ou de uma instrução em texto`)
  }

  const meta = { ...flags, source, media, equipment, pose }
  if (variantOf !== undefined) meta.variantOf = variantOf
  if (joaoRef !== undefined) meta.joaoRef = joaoRef
  if (techCheck !== undefined) meta.techCheck = techCheck
  return { base, meta, at }
}

// Teste de 1 minuto: cada trilha com `placement` responde a uma pergunta. Faixas em ordem crescente de `min`,
// a primeira em 0; `start` é o degrau de partida (da própria trilha). Tudo antes dele conta como feito no teste.
function checkPlacements(tracks, skills, problems) {
  const asked = new Set()
  for (const [trackId, { placement }] of tracks) {
    if (placement === undefined) continue
    const at = `trilha ${trackId}: placement`
    if (!isRecord(placement) || !PLACEMENT_QUESTIONS.includes(placement.question)) {
      problems.push(`${at}: question deve ser ${PLACEMENT_QUESTIONS.join(', ')}`)
      continue
    }
    if (asked.has(placement.question)) problems.push(`${at}: a pergunta ${placement.question} já é de outra trilha`)
    asked.add(placement.question)
    const bands = placement.bands
    if (!Array.isArray(bands) || bands.length < 1 || bands.length > 8) {
      problems.push(`${at}: bands precisa de 1 a 8 faixas`)
      continue
    }
    bands.forEach((band, index) => {
      const ok = isRecord(band) && Object.keys(band).every((key) => ['min', 'start'].includes(key))
        && Number.isInteger(band.min) && band.min >= 0
      if (!ok) problems.push(`${at}: faixa ${index + 1} é { min: número inteiro, start: id }`)
      else if (index === 0 && band.min !== 0) problems.push(`${at}: a primeira faixa começa em 0`)
      else if (index > 0 && !(band.min > bands[index - 1].min)) problems.push(`${at}: faixas em ordem crescente de min`)
      const start = skills.get(band?.start)
      if (!start) problems.push(`${at}: degrau de partida "${band?.start}" não existe`)
      else if (start.track !== trackId) problems.push(`${at}: "${band.start}" é de outra trilha`)
    })
  }
}

export function buildSkillsCatalog(sources, exerciseIds) {
  const problems = []
  const tracks = new Map()
  const skills = new Map()
  const orders = new Set()
  const baseSources = []
  for (const { file, track, skills: nodes } of sources) {
    if (!isRecord(track)) {
      problems.push(`${file}: trilha sem identificação (falta o bloco track)`)
      continue
    }
    const { group, focus = false, placement, ...baseTrack } = track
    const at = `${file}: ${track.id ?? '(trilha sem id)'}`
    if (!groups.includes(group)) problems.push(`${at}: grupo (group) deve ser ${groups.join(', ')}`)
    if (typeof focus !== 'boolean') problems.push(`${at}: focus precisa ser verdadeiro ou falso`)
    if (tracks.has(track.id)) problems.push(`${at}: id de trilha repetido`)
    if (orders.has(track.order)) problems.push(`${at}: ordem de trilha repetida (${track.order})`)
    tracks.set(track.id, { group, focus, ...(placement !== undefined ? { placement } : {}) })
    orders.add(track.order)
    if (!Array.isArray(nodes) || !nodes.length) {
      problems.push(`${at}: a lista de skills está vazia ou ausente`)
      continue
    }
    const baseSkills = []
    for (const node of nodes) {
      if (!isRecord(node)) {
        problems.push(`${at}: skill sem identificação`)
        continue
      }
      const location = `${file}: ${node.id ?? '(skill sem id)'}`
      if (skills.has(node.id)) problems.push(`${location}: id de skill repetido (também em ${skills.get(node.id).at})`)
      const skill = { ...readSkill(node, location, problems), track: track.id }
      skills.set(node.id, skill)
      baseSkills.push(skill.base)
    }
    baseSources.push({ file, track: baseTrack, skills: baseSkills })
  }
  if (problems.length) return { catalog: null, problems }

  checkPlacements(tracks, skills, problems)
  for (const { base, meta, at } of skills.values()) {
    if (meta.variantOf !== undefined) {
      if (!skills.has(meta.variantOf)) problems.push(`${at}: o alvo de variantOf "${meta.variantOf}" não existe`)
      if (meta.variantOf === base.id) problems.push(`${at}: a skill não pode ser variante dela mesma`)
    }
    for (const id of base.prereqs) {
      if (skills.get(id)?.meta.variantOf !== undefined) problems.push(`${at}: a variante "${id}" não pode ser pré-requisito`)
    }
  }
  const { catalog, problems: baseProblems } = buildBaseCatalog(baseSources, exerciseIds)
  for (const problem of baseProblems) {
    const cyclePrefix = 'ciclo nos pré-requisitos: '
    if (problem.startsWith(cyclePrefix)) {
      const [id] = problem.slice(cyclePrefix.length).split(' → ')
      problems.push(`${skills.get(id).at}: ${problem}`)
    } else {
      problems.push(problem)
    }
  }
  if (problems.length) return { catalog: null, problems }
  return {
    catalog: {
      ...catalog,
      version: 2,
      tracks: catalog.tracks.map((track) => ({ ...track, ...tracks.get(track.id) })),
      skills: catalog.skills.map((skill) => ({
        ...skill,
        ...(skill.namePt ? { name: skill.namePt, communityName: skill.name } : {}),
        ...skills.get(skill.id).meta,
      })),
    },
    problems,
  }
}
