// Os campos comuns às duas versões (meta, grafo, progressões, músculos e XP)
// passam pelo mesmo validador. Os metadados da v2 ficam ligados a seus ids.
import { buildSkillsCatalog as buildBaseCatalog } from '../skills/build.js'

const groups = ['push', 'pull', 'legs', 'push-pull', 'transversal']
const sourcesOfSkill = ['joao', 'pesquisa', 'catalogo']
const isText = (value) => typeof value === 'string' && value.trim().length > 0
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

function readSkill(node, at, problems) {
  const { boss = false, entry = false, foundation = false, consequence = false, variantOf, joaoRef, source, techCheck, media = { loop: null, poster: null }, ...base } = node
  const flags = { boss, entry, foundation, consequence }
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

  const meta = { ...flags, source, media }
  if (variantOf !== undefined) meta.variantOf = variantOf
  if (joaoRef !== undefined) meta.joaoRef = joaoRef
  if (techCheck !== undefined) meta.techCheck = techCheck
  return { base, meta, at }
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
    const { group, focus = false, ...baseTrack } = track
    const at = `${file}: ${track.id ?? '(trilha sem id)'}`
    if (!groups.includes(group)) problems.push(`${at}: grupo (group) deve ser ${groups.join(', ')}`)
    if (typeof focus !== 'boolean') problems.push(`${at}: focus precisa ser verdadeiro ou falso`)
    if (tracks.has(track.id)) problems.push(`${at}: id de trilha repetido`)
    if (orders.has(track.order)) problems.push(`${at}: ordem de trilha repetida (${track.order})`)
    tracks.set(track.id, { group, focus })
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
      const skill = readSkill(node, location, problems)
      skills.set(node.id, skill)
      baseSkills.push(skill.base)
    }
    baseSources.push({ file, track: baseTrack, skills: baseSkills })
  }
  if (problems.length) return { catalog: null, problems }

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
