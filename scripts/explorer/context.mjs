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

function normalizeHub(raw, defaultPageKey) {
  return {
    ...raw,
    pageKey: raw.pageKey || defaultPageKey,
  }
}

export function buildContext({ site = loadSite(), catalog = loadCatalog(), env = process.env } = {}) {
  const previa = String(env?.EXPLORER_PREVIA ?? '').trim() === '1'
  const problems = []
  const skillsById = new Map(catalog.skills.map((skill) => [skill.id, skill]))
  // Pré-requisito sempre antes; nível e ordem do catálogo só desempatam (src/lib/explorer/order.js).
  const byLevel = byLevelComparator(catalog.skills)

  const baseHubs = site.hub ? [normalizeHub(site.hub, 'hub')] : []
  const prev = previa ? (site.previa ?? {}) : {}
  const prevHubsRaw = Array.isArray(prev.hubs) ? prev.hubs : prev.hub ? [prev.hub] : []
  const extraHubs = prevHubsRaw.map((item) => normalizeHub(item, item.goal ? `hub-${item.goal}` : `hub-${item.slug}`))
  const hubs = [...baseHubs, ...extraHubs]

  const prevSlugs = prev.slugs ?? {}
  const mergedSlugs = previa ? { ...(site.slugs ?? {}), ...prevSlugs } : (site.slugs ?? {})
  const prevTrails = prev.trails ?? []
  const mergedTrails = previa ? [...(site.trails ?? []), ...prevTrails] : (site.trails ?? [])
  const prevMuscles = prev.muscles ?? []
  const mergedMuscles = previa ? [...(site.muscles ?? []), ...prevMuscles] : (site.muscles ?? [])

  const effectiveSite = previa
    ? { ...site, hubs, slugs: mergedSlugs, trails: mergedTrails, muscles: mergedMuscles }
    : site

  const previaSlugIds = new Set(Object.keys(prevSlugs))
  const publishable = catalog.skills.filter((skill) => skill.publishable || previaSlugIds.has(skill.id))
  const publishableIds = new Set(publishable.map((skill) => skill.id))

  for (const skill of publishable) if (!mergedSlugs?.[skill.id]) problems.push(`skill publicável sem slug em site.yaml: ${skill.id}`)
  for (const id of Object.keys(mergedSlugs ?? {})) {
    if (!skillsById.has(id)) problems.push(`slug de skill inexistente no catálogo: ${id}`)
    else if (!publishableIds.has(id)) problems.push(`slug de skill que não é publicável: ${id}`)
  }
  const slugs = Object.values(mergedSlugs ?? {})
  if (new Set(slugs).size !== slugs.length) problems.push('slug repetido em site.yaml')
  for (const slug of slugs) if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) problems.push(`slug com acento ou caractere inválido: ${slug}`)
  for (const goal of effectiveSite.goals ?? []) if (!skillsById.has(goal.skill)) problems.push(`meta ${goal.key}: skill ${goal.skill} não existe`)
  const hubSlugs = new Set()
  const hubKeys = new Set()
  for (const hub of hubs) {
    if (!publishableIds.has(hub.goal)) problems.push(`a conquista do hub precisa ser publicável: ${hub.goal}`)
    if (hubSlugs.has(hub.slug)) problems.push(`slug de hub repetido: ${hub.slug}`)
    hubSlugs.add(hub.slug)
    if (hubKeys.has(hub.pageKey)) problems.push(`pageKey de hub repetido: ${hub.pageKey}`)
    hubKeys.add(hub.pageKey)
  }
  if (!hubs.length) problems.push('nenhum hub configurado em site.yaml')
  if (problems.length) throw new Error(`Explorer: ${problems.join('; ')}`)

  const previaOnlyPageKeys = new Set(
    previa
      ? [
          ...extraHubs.map((item) => item.pageKey),
          ...Object.values(prevSlugs).map((slug) => `skill-${slug}`),
          ...prevTrails.map((item) => `trilha-${item.slug}`),
          ...prevMuscles.map((item) => `musculo-${item.slug}`),
        ]
      : [],
  )

  const hubLadders = hubs.map((hub) => ({
    hub,
    ids: new Set([...prereqClosure(skillsById, hub.goal), hub.goal]),
  }))

  const hubForSkill = (id) => {
    const skill = skillsById.get(id)
    const containing = hubLadders.filter((entry) => entry.ids.has(id)).map((entry) => entry.hub)
    if (containing.length === 1) return containing[0]
    if (containing.length > 1) {
      return containing.find((hub) => hub.track === skill?.track) ?? containing[0]
    }
    if (skill?.track) {
      const byTrack = hubs.find((hub) => hub.track === skill.track)
      if (byTrack) return byTrack
    }
    return hubs[0]
  }

  const hubForTrack = (trackId) => hubs.find((hub) => hub.track === trackId) ?? null

  const hubForMuscle = (muscle) => {
    const regions = muscle?.regions ?? []
    if (hubs.length <= 1 || !regions.length) return hubs[0]
    let best = hubs[0]
    let bestScore = -1
    for (const hub of hubs) {
      const goal = skillsById.get(hub.goal)
      let score = 0
      if ((goal?.muscles?.primary ?? []).some((key) => regions.includes(key))) score += 4
      for (const skill of publishable) {
        if (hubForSkill(skill.id) !== hub) continue
        if ((skill.muscles?.primary ?? []).some((key) => regions.includes(key))) score += 2
        else if ((skill.muscles?.secondary ?? []).some((key) => regions.includes(key))) score += 1
      }
      if (score > bestScore) {
        bestScore = score
        best = hub
      }
    }
    return best
  }

  const path = (rest = '') => `${BASE_PATH}${rest ? `/${rest}` : ''}/`
  const skillPath = (id) => (mergedSlugs[id] ? path(`skill/${mergedSlugs[id]}`) : null)
  const absolute = (pathname) => new URL(pathname, effectiveSite.baseUrl).href
  const projectId = env.VITE_FIREBASE_PROJECT_ID
  const apiKey = env.VITE_FIREBASE_API_KEY

  return {
    site: effectiveSite,
    catalog,
    tracks: catalog.tracks,
    trackById: new Map(catalog.tracks.map((track) => [track.id, track])),
    skillsById,
    publishable,
    previa,
    hubs,
    hubForSkill,
    hubForTrack,
    hubForMuscle,
    previaOnlyPageKeys,
    indexable: previa ? false : effectiveSite.indexable === true,
    // Caminhos públicos sempre com barra no fim (arquivo <caminho>/index.html no Hosting).
    path,
    skillPath,
    absolute,
    // Cartões de compartilhamento já gerados (public/media/og/<pageKey>.jpg, scripts/explorer/og-cards.mjs).
    ogCards: listOgCards(),
    // Botão "Começar essa progressão no Jota Fit": na prévia aponta para produção (o login não roda no domínio de prévia).
    appSkillHref: (id) => (previa ? absolute(`/skills/${id}`) : `/skills/${id}`),
    prereqClosure: (id) => prereqClosure(skillsById, id).sort(byLevel),
    byLevel,
    muscleLabel: (key) => MUSCLE_LABELS[key] ?? key,
    equipmentLabel: (key) => effectiveSite.equipment?.[key] ?? key,
    // SVG em texto ou null (skill sem figura).
    poseSvg: (id, options = {}) => {
      const skill = skillsById.get(id)
      return renderPoseSvg(skill?.pose, { title: skill?.pose?.alt ?? skill?.name ?? '', ...options })
    },
    // EXPLORER_PREVIA=1 ou EXPLORER_MEDICAO=desligada no build (prévia e QA): nada é contado, para não misturar teste
    // com visita real nem bater nas regras de produção antes de elas serem publicadas.
    measurement: !previa && effectiveSite.measurement === true && env.EXPLORER_MEDICAO !== 'desligada' && projectId && apiKey ? { projectId, apiKey } : null,
    storageKey: STORAGE_KEY,
  }
}
