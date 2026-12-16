// Contexto único das páginas públicas /calistenia (Explorer). CONGELADO (dono: A.N.A.): as frentes leem, não editam.
// Tudo que uma página precisa sai daqui: config do site, catálogo, endereços, figura de pose e caminhos das metas.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'
import { MUSCLE_LABELS } from '../../src/lib/catalog/muscles.js'
import { renderPoseSvg } from '../../src/lib/pose/render.js'
import { byLevelComparator } from '../../src/lib/explorer/order.js'

export const ROOT = resolve(import.meta.dirname, '../..')
export const SITE_FILE = resolve(ROOT, 'content/explorer/site.yaml')
export const CATALOG_FILE = resolve(ROOT, 'public/catalog/skills.v1.json')
export const BASE_PATH = '/calistenia'
// Chave única do aparelho (localStorage, nunca cookie). Formato em .agent-context/FROZEN.md.
export const STORAGE_KEY = 'jf.explorer.v1'

export function loadSite(file = SITE_FILE) {
  return parse(readFileSync(file, 'utf8'))
}

export function loadCatalog(file = CATALOG_FILE) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

// Pré-requisitos (diretos e indiretos) de uma skill, em ordem de nível e depois de trilha/arquivo.
export function prereqClosure(skillsById, id) {
  const seen = new Set()
  const visit = (current) => {
    for (const prereq of skillsById.get(current)?.prereqs ?? []) {
      if (seen.has(prereq)) continue
      seen.add(prereq)
      visit(prereq)
    }
  }
  visit(id)
  return [...seen]
}

// env: { VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_API_KEY } (config web pública); sem elas a medição fica desligada.
function listOgCards() {
  const dir = resolve(import.meta.dirname, '../../public/media/og')
  if (!existsSync(dir)) return new Set()
  return new Set(readdirSync(dir).filter((name) => name.endsWith('.jpg')).map((name) => name.slice(0, -4)))
}

export function buildContext({ site = loadSite(), catalog = loadCatalog(), env = process.env } = {}) {
  const problems = []
  const skillsById = new Map(catalog.skills.map((skill) => [skill.id, skill]))
  // Pré-requisito sempre antes; nível e ordem do catálogo só desempatam (src/lib/explorer/order.js).
  const byLevel = byLevelComparator(catalog.skills)
  const publishable = catalog.skills.filter((skill) => skill.publishable)
  for (const skill of publishable) if (!site.slugs?.[skill.id]) problems.push(`skill publicável sem slug em site.yaml: ${skill.id}`)
  for (const id of Object.keys(site.slugs ?? {})) if (!skillsById.get(id)?.publishable) problems.push(`slug de skill que não é publicável: ${id}`)
  const slugs = Object.values(site.slugs ?? {})
  if (new Set(slugs).size !== slugs.length) problems.push('slug repetido em site.yaml')
  for (const slug of slugs) if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) problems.push(`slug com acento ou caractere inválido: ${slug}`)
  for (const goal of site.goals ?? []) if (!skillsById.has(goal.skill)) problems.push(`meta ${goal.key}: skill ${goal.skill} não existe`)
  if (!skillsById.get(site.hub?.goal)?.publishable) problems.push('a conquista do hub precisa ser publicável')
  if (problems.length) throw new Error(`Explorer: ${problems.join('; ')}`)

  const path = (rest = '') => `${BASE_PATH}${rest ? `/${rest}` : ''}/`
  const skillPath = (id) => (site.slugs[id] ? path(`skill/${site.slugs[id]}`) : null)
  const absolute = (pathname) => new URL(pathname, site.baseUrl).href
  const projectId = env.VITE_FIREBASE_PROJECT_ID
  const apiKey = env.VITE_FIREBASE_API_KEY

  return {
    site,
    catalog,
    tracks: catalog.tracks,
    trackById: new Map(catalog.tracks.map((track) => [track.id, track])),
    skillsById,
    publishable,
    indexable: site.indexable === true,
    // Caminhos públicos sempre com barra no fim (arquivo <caminho>/index.html no Hosting).
    path,
    skillPath,
    absolute,
    // Cartões de compartilhamento já gerados (public/media/og/<pageKey>.jpg, scripts/explorer/og-cards.mjs).
    ogCards: listOgCards(),
    // Botão "Começar essa progressão no Jota Fit": rota do app, sem mudança.
    appSkillHref: (id) => `/skills/${id}`,
    prereqClosure: (id) => prereqClosure(skillsById, id).sort(byLevel),
    byLevel,
    muscleLabel: (key) => MUSCLE_LABELS[key] ?? key,
    equipmentLabel: (key) => site.equipment?.[key] ?? key,
    // SVG em texto ou null (skill sem figura).
    poseSvg: (id, options = {}) => {
      const skill = skillsById.get(id)
      return renderPoseSvg(skill?.pose, { title: skill?.pose?.alt ?? skill?.name ?? '', ...options })
    },
    // EXPLORER_MEDICAO=desligada no build (prévia e QA): nada é contado, para não misturar teste com visita real
    // nem bater nas regras de produção antes de elas serem publicadas.
    measurement: site.measurement === true && env.EXPLORER_MEDICAO !== 'desligada' && projectId && apiKey ? { projectId, apiKey } : null,
    storageKey: STORAGE_KEY,
  }
}
