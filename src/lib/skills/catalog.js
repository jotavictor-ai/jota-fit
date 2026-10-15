// Catálogo estático das skills (public/catalog/skills.v1.json, gerado por scripts/build-skills.mjs a partir de
// content/skills/*.yaml). Carregado na primeira tela que precisa e guardado em memória; fica no precache do
// service worker, então abre sem internet.
export const SKILLS_URL = '/catalog/skills.v1.json'

// Índices do catálogo: trilhas na ordem, skills de cada trilha na ordem pedagógica (tier, depois a ordem do
// arquivo da trilha) e quem cada skill desbloqueia.
export function indexCatalog(json) {
  const tracks = [...json.tracks].sort((a, b) => a.order - b.order)
  const skills = json.skills
  const byId = new Map(skills.map((skill) => [skill.id, skill]))
  const byTrack = new Map(tracks.map((track) => [track.id, skills.filter((skill) => skill.track === track.id).sort((a, b) => a.tier - b.tier)]))
  const children = new Map(skills.map((skill) => [skill.id, []]))
  for (const skill of skills) for (const id of skill.prereqs) children.get(id)?.push(skill.id)
  const trackById = new Map(tracks.map((track) => [track.id, track]))
  return { version: json.version, tracks, skills, byId, byTrack, children, trackById }
}

let pending = null

async function fetchSkills(fetchImpl) {
  const response = await fetchImpl(SKILLS_URL)
  if (!response.ok) {
    const error = new Error(`Catálogo de skills indisponível (${response.status})`)
    error.code = 'unavailable'
    throw error
  }
  return indexCatalog(await response.json())
}

export function loadSkills(fetchImpl = globalThis.fetch.bind(globalThis)) {
  if (!pending) {
    pending = fetchSkills(fetchImpl).catch((error) => {
      pending = null // tenta de novo na próxima vez
      throw error
    })
  }
  return pending
}
