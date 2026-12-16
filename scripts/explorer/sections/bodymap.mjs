// Mapa muscular clicável e filtro de equipamento (HTML gerado no build). Dono: frente do mapa.
// Assinaturas CONGELADAS: renderBodyMap(ctx, { skills, selected? }) e renderEquipmentFilter(ctx, { skills }) => string.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ModelPkg from 'react-body-highlighter'
import { MUSCLES } from '../../../src/lib/catalog/muscles.js'
import { escapeHtml } from '../html.mjs'

const Model = ModelPkg.default || ModelPkg

const BODY_COLOR = 'hsl(240 5% 22%)'
const ACTIVE_COLOR = 'hsl(41 92% 58% / 0.42)'
const SELECTED_COLOR = 'hsl(42 96% 66%)'
const KNOWN_MUSCLES = new Set(MUSCLES)
const MUSCLE_ORDER = new Map(MUSCLES.map((key, index) => [key, index]))
const MIT_NOTICE = '<!-- Mapa muscular: geometria de react-body-highlighter (Licença MIT, Copyright (c) 2020 GV79) -->'

const VIEW_CACHE = new Map()

// Extrai os polígonos do react-body-highlighter via react-dom/server agrupados por região muscular.
function extractViewGroups(view) {
  if (VIEW_CACHE.has(view)) return VIEW_CACHE.get(view)

  const data = MUSCLES.map((muscle, index) => ({
    name: muscle,
    muscles: [muscle],
    frequency: index + 1,
  }))
  const highlightedColors = MUSCLES.map((muscle) => `var(--jf-m-${muscle})`)

  const markup = renderToStaticMarkup(
    React.createElement(Model, {
      type: view,
      data,
      bodyColor: 'var(--jf-m-base)',
      highlightedColors,
    }),
  )

  const groups = []
  const byKey = new Map()
  const pattern = /<polygon\s+points="([^"]+)"\s+style="[^"]*fill:var\(--jf-m-([a-z-]+)\)"\/?>/g
  for (const match of markup.matchAll(pattern)) {
    const points = match[1].trim()
    const key = match[2]
    if (!byKey.has(key)) {
      const entry = { key, points: [] }
      byKey.set(key, entry)
      groups.push(entry)
    }
    byKey.get(key).points.push(points)
  }

  VIEW_CACHE.set(view, groups)
  return groups
}

function normalizeList(value) {
  if (!value) return []
  const raw = Array.isArray(value) ? value : [value]
  return [...new Set(raw.map((item) => String(item).trim()).filter(Boolean))]
}

function skillMuscles(skill) {
  const all = [...(skill?.muscles?.primary ?? []), ...(skill?.muscles?.secondary ?? [])]
  return [...new Set(all.filter((key) => KNOWN_MUSCLES.has(key)))]
}

function summarizeSkills(skills) {
  const counts = new Map()
  const primaries = new Set()
  for (const skill of skills) {
    for (const key of skill?.muscles?.primary ?? []) {
      if (KNOWN_MUSCLES.has(key)) primaries.add(key)
    }
    for (const key of skillMuscles(skill)) {
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  return { counts, primaries }
}

function renderViewSvg(ctx, view, { counts, selectedSet }) {
  const groups = extractViewGroups(view)
  const label = view === 'posterior' ? 'Mapa muscular, vista de costas' : 'Mapa muscular, vista de frente'
  const caption = view === 'posterior' ? 'Costas' : 'Frente'

  const bodyMarkup = groups
    .map(({ key, points }) => {
      if (key === 'base') {
        const polygons = points.map((pts) => `<polygon points="${escapeHtml(pts)}"></polygon>`).join('')
        return `<g class="jf-map-base" fill="${BODY_COLOR}" aria-hidden="true">${polygons}</g>`
      }
      const count = counts.get(key) ?? 0
      if (count === 0) {
        const polygons = points.map((pts) => `<polygon points="${escapeHtml(pts)}"></polygon>`).join('')
        return `<g class="jf-map-inactive" data-muscle-inactive="${escapeHtml(key)}" fill="${BODY_COLOR}" aria-hidden="true">${polygons}</g>`
      }
      const selected = selectedSet.has(key)
      const muscleName = ctx.muscleLabel(key)
      const fill = selected ? SELECTED_COLOR : ACTIVE_COLOR
      const pressed = selected ? 'true' : 'false'
      const polygons = points
        .map((pts, index) =>
          index === 0
            ? `<polygon class="jf-map-hit" data-muscle="${escapeHtml(key)}" data-selected="${pressed}" role="button" tabindex="0" aria-label="${escapeHtml(muscleName)}" aria-pressed="${pressed}" points="${escapeHtml(pts)}"></polygon>`
            : `<polygon class="jf-map-part" data-muscle-part="${escapeHtml(key)}" aria-hidden="true" points="${escapeHtml(pts)}"></polygon>`,
        )
        .join('')
      return `<g class="jf-map-region" data-muscle-group="${escapeHtml(key)}" data-selected="${pressed}" fill="${fill}"><title>${escapeHtml(muscleName)}</title>${polygons}</g>`
    })
    .join('')

  return `<figure class="jf-map-figure" data-map-panel="${view}"><svg class="jf-map-svg" viewBox="0 0 100 200" role="group" aria-label="${escapeHtml(label)}" focusable="false">${bodyMarkup}</svg><figcaption class="jf-map-caption">${caption}</figcaption></figure>`
}

function initialStatusText(ctx, skills, selectedActive) {
  const matched =
    selectedActive.length === 0
      ? skills.length
      : skills.filter((skill) => {
          const muscles = skillMuscles(skill)
          return selectedActive.some((key) => muscles.includes(key))
        }).length

  const noun = matched === 1 ? 'skill' : 'skills'
  if (selectedActive.length === 0) {
    if (matched === 0) return 'Nenhuma skill disponível.'
    return matched === 1 ? '1 skill disponível.' : `${matched} skills disponíveis.`
  }
  const names = selectedActive.map((key) => ctx.muscleLabel(key)).join(', ')
  if (matched === 0) return `Nenhuma skill encontrada para ${names}.`
  return `${matched} ${noun} para ${names}.`
}

function muscleViewsMap() {
  const views = new Map()
  for (const view of ['anterior', 'posterior']) {
    for (const { key } of extractViewGroups(view)) {
      if (key === 'base') continue
      if (!views.has(key)) views.set(key, [])
      views.get(key).push(view)
    }
  }
  return views
}

function encodeSkillIndex(skills) {
  return skills
    .map((skill) => `${skillMuscles(skill).join(',')}|${normalizeList(skill?.equipment).join(',')}`)
    .join(';')
}

export function renderBodyMap(ctx, { skills = [], selected = [] } = {}) {
  const list = Array.isArray(skills) ? skills : []
  const { counts } = summarizeSkills(list)
  const activeKeys = [...counts.keys()].sort(
    (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || (MUSCLE_ORDER.get(a) ?? 99) - (MUSCLE_ORDER.get(b) ?? 99),
  )

  const selectedRequested = normalizeList(selected)
  const selectedActive = selectedRequested.filter((key) => counts.has(key))
  const selectedSet = new Set(selectedActive)
  const viewsByMuscle = muscleViewsMap()

  // No celular, começa na vista de costas se todas as regiões selecionadas só aparecem atrás.
  const initialView =
    selectedActive.length > 0 && selectedActive.every((key) => !(viewsByMuscle.get(key) ?? []).includes('anterior'))
      ? 'posterior'
      : 'anterior'

  const anteriorSvg = renderViewSvg(ctx, 'anterior', { counts, selectedSet })
  const posteriorSvg = renderViewSvg(ctx, 'posterior', { counts, selectedSet })

  const muscleButtons = activeKeys
    .map((key) => {
      const selectedNow = selectedSet.has(key)
      const label = ctx.muscleLabel(key)
      const count = counts.get(key) ?? 0
      const views = (viewsByMuscle.get(key) ?? ['anterior']).join(' ')
      return `<button type="button" class="jf-chip jf-map-muscle-btn" data-muscle-option="${escapeHtml(key)}" data-views="${escapeHtml(views)}" aria-pressed="${selectedNow ? 'true' : 'false'}"><span class="jf-map-muscle-name">${escapeHtml(label)}</span><span class="jf-map-muscle-count" aria-hidden="true">${count}</span></button>`
    })
    .join('')

  const statusText = initialStatusText(ctx, list, selectedActive)
  const hasSelection = selectedActive.length > 0

  return `${MIT_NOTICE}<section class="jf-map jf-card" data-bodymap data-view="${initialView}" data-selected="${escapeHtml(selectedActive.join(' '))}" data-has-selection="${hasSelection ? 'true' : 'false'}" data-count="${list.length}" data-skill-index="${escapeHtml(encodeSkillIndex(list))}" aria-label="Mapa muscular">` +
    `<div class="jf-map-head">` +
      `<div class="jf-map-copy">` +
        `<h2 class="jf-h2 jf-map-title">Mapa muscular</h2>` +
        `<p class="jf-map-sub">Toque no corpo ou escolha um músculo.</p>` +
      `</div>` +
      `<div class="jf-map-switch" role="group" aria-label="Vista do corpo">` +
        `<span class="jf-map-switch-pill" aria-hidden="true"></span>` +
        `<button type="button" class="jf-map-switch-btn" data-map-view="anterior" aria-pressed="${initialView === 'anterior' ? 'true' : 'false'}">Frente</button>` +
        `<button type="button" class="jf-map-switch-btn" data-map-view="posterior" aria-pressed="${initialView === 'posterior' ? 'true' : 'false'}">Costas</button>` +
      `</div>` +
    `</div>` +
    `<div class="jf-map-stage">${anteriorSvg}${posteriorSvg}</div>` +
    `<div class="jf-map-legend" aria-hidden="true">` +
      `<span class="jf-map-legend-item"><span class="jf-map-dot jf-map-dot--active"></span>Com skill</span>` +
      `<span class="jf-map-legend-item"><span class="jf-map-dot jf-map-dot--selected"></span>Selecionado</span>` +
    `</div>` +
    (muscleButtons
      ? `<div class="jf-map-list" role="group" aria-label="Escolher músculo pela lista">${muscleButtons}</div>`
      : '') +
    `<div class="jf-map-status-row">` +
      `<p class="jf-map-status" data-filter-status role="status" aria-live="polite" aria-atomic="true">${escapeHtml(statusText)}</p>` +
      `<button type="button" class="jf-map-clear-inline" data-filter-clear${hasSelection ? '' : ' hidden'}>Limpar filtros</button>` +
    `</div>` +
  `</section>`
}

export function renderEquipmentFilter(ctx, { skills = [] } = {}) {
  const list = Array.isArray(skills) ? skills : []
  const used = new Set(list.flatMap((skill) => normalizeList(skill?.equipment)))
  if (used.size === 0) {
    return `<section class="jf-map-equip" data-equipment-filter aria-label="Filtrar por equipamento" hidden></section>`
  }

  const configuredOrder = Object.keys(ctx?.site?.equipment ?? {})
  const ordered = [
    ...configuredOrder.filter((key) => used.has(key)),
    ...[...used].filter((key) => !configuredOrder.includes(key)).sort(),
  ]

  const chips = ordered
    .map(
      (key) =>
        `<button type="button" class="jf-chip jf-map-chip" data-equipment-option="${escapeHtml(key)}" aria-pressed="false">${escapeHtml(ctx.equipmentLabel(key))}</button>`,
    )
    .join('')

  return (
    `<section class="jf-map-equip" data-equipment-filter aria-label="Filtrar por equipamento">` +
      `<span class="jf-map-equip-label">Equipamento</span>` +
      `<div class="jf-map-chips" role="group" aria-label="Filtrar por equipamento">` +
        `<button type="button" class="jf-chip jf-map-chip" data-equipment-all aria-pressed="true">Tudo</button>` +
        chips +
      `</div>` +
    `</section>`
  )
}
