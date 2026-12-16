/* global document, window, history, URL, URLSearchParams, requestAnimationFrame */
// Mapa muscular clicável e filtro de equipamento no navegador. Dono: frente do mapa.
// Sem React e sem dependências externas: funções puras exportadas para teste + controlador DOM.

export function parseTokens(value) {
  if (!value) return []
  const items = Array.isArray(value) ? value : String(value).split(/[\s,]+/)
  const out = []
  for (const item of items) {
    const clean = String(item ?? '').trim()
    if (clean && !out.includes(clean)) out.push(clean)
  }
  return out
}

export function matchesSkill(skill, filter = {}) {
  const skillMuscles = parseTokens(skill?.muscles)
  const skillEquipment = parseTokens(skill?.equipment)
  const selectedMuscles = parseTokens([...parseTokens(filter?.muscles), ...parseTokens(filter?.muscle)])
  const selectedEquipment = parseTokens(filter?.equipment)

  const muscleOk = selectedMuscles.length === 0 || selectedMuscles.some((m) => skillMuscles.includes(m))
  const equipmentOk = selectedEquipment.length === 0 || selectedEquipment.some((e) => skillEquipment.includes(e))
  return muscleOk && equipmentOk
}

export function filterSkills(skills, filter = {}) {
  return (skills ?? []).filter((skill) => matchesSkill(skill, filter))
}

export function toggleMuscle(current, muscle) {
  const list = parseTokens(current)
  const key = String(muscle ?? '').trim()
  if (!key) return list
  return list.includes(key) ? list.filter((item) => item !== key) : [key]
}

export function toggleEquipment(current, equipment) {
  const list = parseTokens(current)
  const key = String(equipment ?? '').trim()
  if (!key) return list
  return list.includes(key) ? list.filter((item) => item !== key) : [...list, key]
}

export function parseFilterParams(search = '') {
  const params = new URLSearchParams(search)
  return {
    muscles: parseTokens(params.get('musculo')),
    equipment: parseTokens(params.get('equipamento')),
    hasMuscleParam: params.has('musculo'),
    hasEquipmentParam: params.has('equipamento'),
  }
}

export function buildFilterUrl(href, { muscles = [], equipment = [] } = {}) {
  const url = new URL(href, 'https://explorer.local')
  const m = parseTokens(muscles)
  const e = parseTokens(equipment)
  if (m.length) url.searchParams.set('musculo', m.join(','))
  else url.searchParams.delete('musculo')
  if (e.length) url.searchParams.set('equipamento', e.join(','))
  else url.searchParams.delete('equipamento')
  return `${url.pathname}${url.search}${url.hash}`
}

function joinLabels(labels) {
  if (labels.length <= 1) return labels[0] ?? ''
  if (labels.length === 2) return `${labels[0]} e ${labels[1]}`
  return `${labels.slice(0, -1).join(', ')} e ${labels[labels.length - 1]}`
}

export function formatFilterStatus(count, { muscles = [], equipment = [], muscleLabels = {}, equipmentLabels = {} } = {}) {
  const mList = parseTokens(muscles)
  const eList = parseTokens(equipment)
  const hasFilter = mList.length > 0 || eList.length > 0
  const getLabel = (source, key) => (source instanceof Map ? source.get(key) : source?.[key])

  if (!hasFilter) {
    if (count === 0) return 'Nenhuma skill disponível.'
    return count === 1 ? '1 skill disponível.' : `${count} skills disponíveis.`
  }

  const names = [
    ...mList.map((key) => getLabel(muscleLabels, key)).filter(Boolean),
    ...eList.map((key) => getLabel(equipmentLabels, key)).filter(Boolean),
  ]
  const described = joinLabels(names)

  if (count === 0) {
    return described ? `Nenhuma skill encontrada para ${described}.` : 'Nenhuma skill encontrada para esse filtro.'
  }
  const noun = count === 1 ? 'skill' : 'skills'
  return described ? `${count} ${noun} para ${described}.` : `${count} ${noun} encontradas.`
}

function parseSkillIndex(raw) {
  if (!raw) return []
  return raw
    .split(';')
    .filter(Boolean)
    .map((entry) => {
      const [muscles = '', equipment = ''] = entry.split('|')
      return { muscles: parseTokens(muscles), equipment: parseTokens(equipment) }
    })
}

function triggerIgnite(elements) {
  for (const el of elements) {
    el.classList.remove('jf-map-ignite')
    // Reinicia a transição de brilho ao tocar repetidamente na mesma região.
    void el.getBoundingClientRect()
    el.classList.add('jf-map-ignite')
    el.addEventListener('animationend', () => el.classList.remove('jf-map-ignite'), { once: true })
  }
}

export function initBodyMap(root = document) {
  const mapEl = root.querySelector('[data-bodymap]')
  const equipEl = root.querySelector('[data-equipment-filter]')
  const scopeEl = root.querySelector('[data-filter-scope]')
  if (!mapEl && !equipEl && !scopeEl) return null

  const cards = [...(scopeEl || root).querySelectorAll('[data-skill-card]')]
  const emptyEl = (scopeEl && scopeEl.querySelector('[data-filter-empty]')) || root.querySelector('[data-filter-empty]')
  const statusEl = (mapEl && mapEl.querySelector('[data-filter-status]')) || root.querySelector('[data-filter-status]')
  const fallbackSkills = parseSkillIndex(mapEl?.dataset.skillIndex)

  const regionGroups = mapEl ? [...mapEl.querySelectorAll('[data-muscle-group]')] : []
  const regions = mapEl ? [...mapEl.querySelectorAll('[data-muscle]')] : []
  const muscleButtons = mapEl ? [...mapEl.querySelectorAll('[data-muscle-option]')] : []
  const viewButtons = mapEl ? [...mapEl.querySelectorAll('[data-map-view]')] : []
  const allEquipBtn = equipEl ? equipEl.querySelector('[data-equipment-all]') : null
  const equipButtons = equipEl ? [...equipEl.querySelectorAll('[data-equipment-option]')] : []

  if (emptyEl && !emptyEl.querySelector('button')) {
    const clearBtn = root.createElement('button')
    clearBtn.type = 'button'
    clearBtn.className = 'jf-btn jf-btn--ghost jf-map-empty-btn'
    clearBtn.setAttribute('data-filter-clear', '')
    clearBtn.textContent = 'Limpar filtros'
    emptyEl.appendChild(clearBtn)
  }

  const muscleLabels = new Map()
  for (const btn of muscleButtons) {
    const key = btn.dataset.muscleOption
    const nameEl = btn.querySelector('.jf-map-muscle-name')
    if (key) muscleLabels.set(key, (nameEl ? nameEl.textContent : btn.textContent).trim())
  }
  for (const region of regions) {
    const key = region.dataset.muscle
    const label = region.getAttribute('aria-label')
    if (key && label && !muscleLabels.has(key)) muscleLabels.set(key, label.trim())
  }

  const equipmentLabels = new Map()
  for (const btn of equipButtons) {
    const key = btn.dataset.equipmentOption
    if (key) equipmentLabels.set(key, btn.textContent.trim())
  }

  const defaultMuscles = parseTokens(mapEl?.dataset.selected)
  const readInitialState = () => {
    const query = parseFilterParams(window.location.search)
    return {
      muscles: query.hasMuscleParam ? query.muscles : defaultMuscles,
      equipment: query.hasEquipmentParam ? query.equipment : [],
    }
  }

  let state = readInitialState()
  const inlineClearBtn = mapEl ? mapEl.querySelector('[data-filter-clear]') : null

  const setView = (view) => {
    if (!mapEl || (view !== 'anterior' && view !== 'posterior')) return
    mapEl.dataset.view = view
    for (const btn of viewButtons) {
      btn.setAttribute('aria-pressed', btn.dataset.mapView === view ? 'true' : 'false')
    }
  }

  const revealMuscleView = (muscleKey) => {
    if (!mapEl) return
    const btn = muscleButtons.find((item) => item.dataset.muscleOption === muscleKey)
    const views = parseTokens(btn?.dataset.views)
    if (views.length && !views.includes(mapEl.dataset.view)) {
      setView(views[0])
    }
  }

  const apply = ({ syncUrl = false, pulseMuscle = null } = {}) => {
    const selectedSet = new Set(state.muscles)
    const equipSet = new Set(state.equipment)

    if (mapEl) {
      mapEl.dataset.selected = state.muscles.join(' ')
      mapEl.dataset.hasSelection = state.muscles.length > 0 ? 'true' : 'false'
    }

    const pulsed = []
    for (const group of regionGroups) {
      const key = group.dataset.muscleGroup
      const active = selectedSet.has(key)
      group.dataset.selected = active ? 'true' : 'false'
      if (pulseMuscle && key === pulseMuscle && active) pulsed.push(group)
    }
    for (const region of regions) {
      const key = region.dataset.muscle
      const active = selectedSet.has(key)
      region.setAttribute('aria-pressed', active ? 'true' : 'false')
      region.dataset.selected = active ? 'true' : 'false'
    }
    if (pulsed.length) triggerIgnite(pulsed)

    for (const btn of muscleButtons) {
      const active = selectedSet.has(btn.dataset.muscleOption)
      btn.setAttribute('aria-pressed', active ? 'true' : 'false')
    }

    if (allEquipBtn) {
      allEquipBtn.setAttribute('aria-pressed', equipSet.size === 0 ? 'true' : 'false')
    }
    for (const btn of equipButtons) {
      const active = equipSet.has(btn.dataset.equipmentOption)
      btn.setAttribute('aria-pressed', active ? 'true' : 'false')
    }

    let visibleCount = 0
    if (cards.length > 0) {
      for (const card of cards) {
        const show = matchesSkill(
          { muscles: card.dataset.muscles, equipment: card.dataset.equipment },
          state,
        )
        card.hidden = !show
        if (show) visibleCount += 1
      }
      if (emptyEl) emptyEl.hidden = visibleCount > 0
    } else {
      visibleCount = filterSkills(fallbackSkills, state).length
    }

    if (statusEl) {
      statusEl.textContent = formatFilterStatus(visibleCount, {
        muscles: state.muscles,
        equipment: state.equipment,
        muscleLabels,
        equipmentLabels,
      })
    }

    if (inlineClearBtn) {
      inlineClearBtn.hidden = state.muscles.length === 0 && state.equipment.length === 0
    }

    if (syncUrl && typeof history !== 'undefined' && history.replaceState) {
      const nextUrl = buildFilterUrl(window.location.href, state)
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`
      if (nextUrl !== currentUrl) history.replaceState(null, '', nextUrl)
    }
  }

  const handleMuscleSelect = (muscleKey, fromList = false) => {
    const nextMuscles = toggleMuscle(state.muscles, muscleKey)
    state = { ...state, muscles: nextMuscles }
    if (fromList && nextMuscles.includes(muscleKey)) revealMuscleView(muscleKey)
    apply({ syncUrl: true, pulseMuscle: nextMuscles.includes(muscleKey) ? muscleKey : null })
  }

  const clearAll = () => {
    state = { muscles: [], equipment: [] }
    apply({ syncUrl: true })
  }

  for (const group of regionGroups) {
    group.addEventListener('click', () => handleMuscleSelect(group.dataset.muscleGroup, false))
  }

  for (const region of regions) {
    region.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        handleMuscleSelect(region.dataset.muscle, false)
      }
    })
  }

  for (const btn of muscleButtons) {
    btn.addEventListener('click', () => handleMuscleSelect(btn.dataset.muscleOption, true))
  }

  for (const btn of viewButtons) {
    btn.addEventListener('click', () => setView(btn.dataset.mapView))
  }

  if (allEquipBtn) {
    allEquipBtn.addEventListener('click', () => {
      state = { ...state, equipment: [] }
      apply({ syncUrl: true })
    })
  }

  for (const btn of equipButtons) {
    btn.addEventListener('click', () => {
      state = { ...state, equipment: toggleEquipment(state.equipment, btn.dataset.equipmentOption) }
      apply({ syncUrl: true })
    })
  }

  if (inlineClearBtn) {
    inlineClearBtn.addEventListener('click', clearAll)
  }

  if (emptyEl) {
    emptyEl.addEventListener('click', (event) => {
      if (event.target.closest('[data-filter-clear], button')) clearAll()
    })
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', () => {
      state = readInitialState()
      if (state.muscles.length === 1) revealMuscleView(state.muscles[0])
      apply({ syncUrl: false })
    })
  }

  // Se o endereço trouxe um músculo só de costas, abre já na vista certa no celular.
  if (state.muscles.length === 1) revealMuscleView(state.muscles[0])
  apply({ syncUrl: false })

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => root.documentElement?.classList.add('jf-map-ready'))
  }

  return { getState: () => ({ ...state }), clearAll }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initBodyMap(document), { once: true })
  } else {
    initBodyMap(document)
  }
}
