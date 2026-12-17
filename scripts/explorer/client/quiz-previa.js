/* global window, document, MutationObserver */
// Extensão de prévia do teste de 1 minuto (carregada só quando EXPLORER_PREVIA=1).
// Mostra um link discreto para o hub da conquista escolhida no resultado do teste.

export function resolveGoalHub(goalHubs, goalKey) {
  if (!goalHubs || !goalKey) return null
  const entry = goalHubs[goalKey]
  if (!entry || !entry.href || !entry.label) return null
  return entry
}

export function initQuizPrevia(root) {
  const hubsEl = root.querySelector('[data-quiz-hubs]')
  const wrapEl = root.querySelector('[data-quiz-hub-wrap]')
  const linkEl = root.querySelector('[data-quiz-hub-link]')
  const goalsEl = root.querySelector('[data-quiz-goals]')
  const resultViewEl = root.querySelector('[data-quiz-result-view]')
  if (!hubsEl || !wrapEl || !linkEl || !goalsEl || !resultViewEl) return null

  let goalHubs
  try {
    goalHubs = JSON.parse(hubsEl.textContent)
  } catch {
    return null
  }

  let wasResultVisible = !resultViewEl.hidden

  const sync = () => {
    const isVisible = !resultViewEl.hidden
    if (!isVisible) {
      wasResultVisible = false
      wrapEl.hidden = true
      return
    }
    if (!wasResultVisible && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
    wasResultVisible = true

    const active = goalsEl.querySelector('[data-goal][aria-pressed="true"]')
    const hub = resolveGoalHub(goalHubs, active?.dataset?.goal)
    if (hub) {
      linkEl.setAttribute('href', hub.href)
      linkEl.textContent = hub.label
      wrapEl.hidden = false
    } else {
      linkEl.removeAttribute('href')
      linkEl.textContent = ''
      wrapEl.hidden = true
    }
  }

  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver(sync)
    observer.observe(goalsEl, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-pressed'],
    })
    observer.observe(resultViewEl, {
      attributes: true,
      attributeFilter: ['hidden'],
    })
  }

  sync()
  return { sync }
}

if (typeof document !== 'undefined') {
  const boot = () => {
    for (const root of document.querySelectorAll('[data-quiz]')) {
      initQuizPrevia(root)
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true })
  } else {
    boot()
  }
}
