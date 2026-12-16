/* global window, document, localStorage, HTMLElement */
// Teste de 1 minuto no navegador. Dono: frente TESTE.
// Calcula tudo localmente com src/lib/explorer/placement.js, grava jf.explorer.v1.quiz no localStorage
// (preservando origin do track.js) e chama window.jfTrack?.('teste') ao mostrar o resultado. Zero rede própria.
import {
  QUIZ_QUESTIONS,
  buildPlacementIndex,
  calculatePlacement,
  parseAnswer,
  resetTrackStepDown,
  stepDownTrack,
} from '../../../src/lib/explorer/placement.js'

const TOTAL_STEPS = QUIZ_QUESTIONS.length

function readStored(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function saveQuizToStorage(key, result) {
  try {
    const existing = readStored(key)
    const next = { v: 1 }
    if (existing?.origin && typeof existing.origin === 'object') {
      next.origin = existing.origin
    }
    next.quiz = {
      goal: result.goal.key,
      start: result.start,
      answers: result.answers,
      at: new Date().toISOString(),
    }
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    // Armazenamento bloqueado (ex.: aba privada): o teste continua normal na tela.
  }
}

function formatAnswer(value, question) {
  if (question.unit === 's') return `${value} s`
  if (question.key === 'flexoes') return value === 1 ? '1 flexão' : `${value} flexões`
  if (question.key === 'barras') return value === 1 ? '1 barra' : `${value} barras`
  return value === 1 ? '1 agachamento' : `${value} agachamentos`
}

function formatShortcut(value, question) {
  return question.unit === 's' ? `${value} s` : String(value)
}

function clonePose(root, skillId) {
  const tpl = root.querySelector(`template[data-pose="${skillId}"]`)
  if (!tpl) return null
  return tpl.content.cloneNode(true)
}

function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild)
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined && text !== null) node.textContent = text
  return node
}

function focusHeading(node) {
  if (node instanceof HTMLElement) {
    node.focus({ preventScroll: true })
  }
}

function replayAnimation(node, className, dir) {
  node.classList.remove(className)
  if (dir) node.dataset.dir = dir
  void node.offsetWidth
  node.classList.add(className)
}

function initQuiz(root) {
  const dataEl = root.querySelector('[data-quiz-data]')
  if (!dataEl) return
  let payload
  try {
    payload = JSON.parse(dataEl.textContent)
  } catch {
    return
  }

  const index = buildPlacementIndex(payload)
  const nojsEl = root.querySelector('[data-quiz-nojs]')
  const stageEl = root.querySelector('[data-quiz-stage]')
  const stepViewEl = root.querySelector('[data-quiz-step-view]')
  const resultViewEl = root.querySelector('[data-quiz-result-view]')
  const backBtn = root.querySelector('[data-quiz-back]')
  const counterEl = root.querySelector('[data-quiz-counter]')
  const barEl = root.querySelector('[data-quiz-bar]')
  const barFillEl = root.querySelector('[data-quiz-bar-fill]')
  const formEl = root.querySelector('[data-quiz-form]')
  const slideEl = root.querySelector('[data-quiz-slide]')
  const qTitleEl = root.querySelector('[data-quiz-qtitle]')
  const qHintEl = root.querySelector('[data-quiz-qhint]')
  const inputLabelEl = root.querySelector('[data-quiz-input-label]')
  const inputEl = root.querySelector('[data-quiz-input]')
  const unitEl = root.querySelector('[data-quiz-unit]')
  const decBtn = root.querySelector('[data-quiz-dec]')
  const incBtn = root.querySelector('[data-quiz-inc]')
  const shortcutsEl = root.querySelector('[data-quiz-shortcuts]')
  const errorEl = root.querySelector('[data-quiz-error]')
  const nextLabelEl = root.querySelector('[data-quiz-next-label]')

  const pageTitleEl = root.querySelector('[data-quiz-page-title]')
  const restartTopBtn = root.querySelector('[data-quiz-restart-top]')
  const liveEl = root.querySelector('[data-quiz-live]')
  const goalsEl = root.querySelector('[data-quiz-goals]')
  const countEl = root.querySelector('[data-quiz-count]')
  const verdictHeadingEl = root.querySelector('[data-quiz-verdict-heading]')
  const verdictNoteEl = root.querySelector('[data-quiz-verdict-note]')
  const nextPoseEl = root.querySelector('[data-quiz-next-pose]')
  const nextTagEl = root.querySelector('[data-quiz-next-tag]')
  const nextNameEl = root.querySelector('[data-quiz-next-name]')
  const nextSubEl = root.querySelector('[data-quiz-next-sub]')
  const nextCritEl = root.querySelector('[data-quiz-next-crit]')
  const nextGuideEl = root.querySelector('[data-quiz-next-guide]')
  const ctaEl = root.querySelector('[data-quiz-cta]')
  const tracksEl = root.querySelector('[data-quiz-tracks]')
  const ladderTitleEl = root.querySelector('[data-quiz-ladder-title]')
  const ladderSubEl = root.querySelector('[data-quiz-ladder-sub]')
  const ladderEl = root.querySelector('[data-quiz-ladder]')
  const restartBtns = [...root.querySelectorAll('[data-quiz-restart]')]

  const state = {
    view: 'step', // 'step' | 'result'
    step: 0,
    raw: { flexoes: '0', barras: '0', prancha: '0', agachamentos: '0' },
    goalKey: payload.defaultGoal || payload.goals[0]?.key || 'parada-de-mao',
    stepsDown: {},
    trackedThisRun: false,
  }

  function currentQuestion() {
    return QUIZ_QUESTIONS[state.step]
  }

  function showError(message) {
    if (!message) {
      errorEl.hidden = true
      errorEl.textContent = ''
      inputEl.removeAttribute('aria-invalid')
      return
    }
    errorEl.hidden = false
    errorEl.textContent = message
    inputEl.setAttribute('aria-invalid', 'true')
  }

  function syncShortcuts(question, valueText) {
    const parsed = parseAnswer(question.key, valueText)
    const buttons = shortcutsEl.querySelectorAll('button[data-shortcut]')
    for (const btn of buttons) {
      const target = Number(btn.dataset.shortcut)
      const active = parsed.ok && parsed.value === target
      btn.setAttribute('aria-pressed', active ? 'true' : 'false')
    }
    if (parsed.ok) {
      decBtn.disabled = parsed.value <= 0
      incBtn.disabled = parsed.value >= question.max
    } else {
      decBtn.disabled = false
      incBtn.disabled = false
    }
  }

  function renderStep({ focus = false, dir = null } = {}) {
    state.view = 'step'
    root.classList.remove('jf-quiz--result')
    if (pageTitleEl) pageTitleEl.textContent = 'Descubra seu degrau'
    if (restartTopBtn) restartTopBtn.hidden = true
    stepViewEl.hidden = false
    resultViewEl.hidden = true

    const q = currentQuestion()
    const num = state.step + 1

    backBtn.hidden = state.step === 0
    counterEl.textContent = `Pergunta ${num} de ${TOTAL_STEPS}`
    barEl.setAttribute('aria-valuenow', String(num))
    barFillEl.style.transform = `scaleX(${num / TOTAL_STEPS})`

    qTitleEl.textContent = q.label
    qHintEl.textContent = q.hint
    inputLabelEl.textContent = `${q.shortLabel} (${q.unitLong})`
    inputEl.value = state.raw[q.key]
    inputEl.setAttribute('enterkeyhint', num === TOTAL_STEPS ? 'done' : 'next')
    unitEl.textContent = q.unitLong
    decBtn.setAttribute('aria-label', `Diminuir ${q.shortLabel.toLowerCase()} em ${q.step}`)
    incBtn.setAttribute('aria-label', `Aumentar ${q.shortLabel.toLowerCase()} em ${q.step}`)
    nextLabelEl.textContent = num === TOTAL_STEPS ? 'Ver meu degrau' : 'Próxima pergunta'

    clearNode(shortcutsEl)
    for (const val of q.shortcuts) {
      const chip = el('button', 'jf-chip jf-quiz-chip', formatShortcut(val, q))
      chip.type = 'button'
      chip.dataset.shortcut = String(val)
      chip.setAttribute('aria-label', `Definir ${formatAnswer(val, q)}`)
      chip.addEventListener('click', () => {
        state.raw[q.key] = String(val)
        inputEl.value = String(val)
        showError(null)
        syncShortcuts(q, state.raw[q.key])
        replayAnimation(inputEl, 'jf-quiz-bump')
      })
      shortcutsEl.appendChild(chip)
    }

    showError(null)
    syncShortcuts(q, state.raw[q.key])

    if (dir) replayAnimation(slideEl, 'jf-quiz-slide-in', dir)
    if (focus) focusHeading(qTitleEl)
  }

  function announce(text) {
    liveEl.textContent = ''
    window.setTimeout(() => {
      liveEl.textContent = text
    }, 30)
  }

  function renderResult({ focus = false, announceChange = true, animate = false } = {}) {
    const result = calculatePlacement(index, state.raw, {
      goals: payload.goals,
      goalKey: state.goalKey,
      stepsDown: state.stepsDown,
    })
    if (!result.ok) {
      const firstBad = QUIZ_QUESTIONS.findIndex((q) => result.errors[q.key])
      if (firstBad >= 0) {
        state.step = firstBad
        renderStep({ focus: true })
        showError(result.errors[QUIZ_QUESTIONS[firstBad].key])
      }
      return
    }

    state.view = 'result'
    root.classList.add('jf-quiz--result')
    if (pageTitleEl) pageTitleEl.textContent = 'Seu ponto de partida'
    if (restartTopBtn) restartTopBtn.hidden = false
    stepViewEl.hidden = true
    resultViewEl.hidden = false

    saveQuizToStorage(payload.storageKey, result)
    if (!state.trackedThisRun) {
      state.trackedThisRun = true
      window.jfTrack?.('teste')
    }

    // Metas
    clearNode(goalsEl)
    for (const goal of payload.goals) {
      const btn = el('button', 'jf-chip jf-quiz-goal-btn', goal.label)
      btn.type = 'button'
      btn.dataset.goal = goal.key
      btn.setAttribute('aria-pressed', goal.key === result.goal.key ? 'true' : 'false')
      btn.addEventListener('click', () => {
        if (state.goalKey === goal.key) return
        state.goalKey = goal.key
        renderResult({ focus: false, announceChange: true, animate: false })
      })
      goalsEl.appendChild(btn)
    }

    // Veredito principal
    const remainingCount = result.remaining.length
    const destSkill = index.skillsById.get(result.destination)
    countEl.textContent = String(remainingCount)

    if (result.goalReached) {
      verdictHeadingEl.textContent = `Você já passa de ${result.goal.label}`
      verdictNoteEl.textContent = 'Pelos seus números, esse degrau já ficou para trás. Seu ponto de partida nessa trilha está logo abaixo.'
      nextTagEl.textContent = 'Seu ponto de partida'
    } else {
      verdictHeadingEl.textContent = remainingCount === 1
        ? `Falta 1 degrau até ${result.goal.label}`
        : `Faltam ${remainingCount} degraus até ${result.goal.label}`
      verdictNoteEl.textContent = 'Ordem pensada para construir força e controle sem pular base.'
      nextTagEl.textContent = 'Comece por este degrau'
    }

    clearNode(nextPoseEl)
    const destPose = destSkill ? clonePose(root, destSkill.id) : null
    if (destPose) {
      nextPoseEl.appendChild(destPose)
      nextPoseEl.hidden = false
    } else {
      nextPoseEl.hidden = true
    }

    if (destSkill) {
      nextNameEl.textContent = destSkill.name
      if (destSkill.communityName && destSkill.communityName !== destSkill.name) {
        nextSubEl.textContent = destSkill.communityName
        nextSubEl.hidden = false
      } else {
        nextSubEl.textContent = ''
        nextSubEl.hidden = true
      }
      nextCritEl.textContent = destSkill.criterion
      if (destSkill.path) {
        nextGuideEl.href = destSkill.path
        nextGuideEl.hidden = false
      } else {
        nextGuideEl.removeAttribute('href')
        nextGuideEl.hidden = true
      }
      ctaEl.href = destSkill.appHref || `/skills/${destSkill.id}`
    }

    // 4 trilhas
    clearNode(tracksEl)
    for (const item of result.tracks) {
      const q = QUIZ_QUESTIONS.find((entry) => entry.key === item.questionKey)
      const card = el('article', 'jf-card jf-quiz-track')
      card.dataset.track = item.trackId

      const top = el('div', 'jf-quiz-track-top')
      top.appendChild(el('h3', 'jf-quiz-track-name', item.trackName))
      top.appendChild(el('span', 'jf-quiz-answer-pill', formatAnswer(item.answer, q)))
      card.appendChild(top)

      const body = el('div', 'jf-quiz-track-body')
      const poseFrag = clonePose(root, item.startSkillId)
      if (poseFrag) {
        const poseBox = el('div', 'jf-quiz-pose')
        poseBox.appendChild(poseFrag)
        body.appendChild(poseBox)
      }

      const info = el('div', 'jf-quiz-track-info')
      const metaRow = el('div', 'jf-quiz-track-meta')
      metaRow.appendChild(el('span', 'jf-quiz-level', `Nível ${item.skill.tier}`))
      if (item.steppedDown) {
        metaRow.appendChild(el('span', 'jf-quiz-adjusted', 'Ajustado'))
      }
      info.appendChild(metaRow)
      info.appendChild(el('p', 'jf-quiz-skill-name', item.skill.name))
      if (item.skill.communityName && item.skill.communityName !== item.skill.name) {
        info.appendChild(el('p', 'jf-quiz-skill-sub', item.skill.communityName))
      }
      info.appendChild(el('p', 'jf-quiz-skill-crit', item.skill.criterion))
      body.appendChild(info)
      card.appendChild(body)

      const foot = el('div', 'jf-quiz-track-foot')
      if (item.skill.path) {
        const guide = el('a', 'jf-quiz-inline-link', 'Ver como fazer')
        guide.href = item.skill.path
        foot.appendChild(guide)
      }
      if (item.canStepDown) {
        const downBtn = el('button', 'jf-quiz-stepdown', 'Acho que errou, descer um degrau')
        downBtn.type = 'button'
        downBtn.dataset.stepDown = item.trackId
        downBtn.addEventListener('click', () => {
          state.stepsDown = stepDownTrack(state.stepsDown, item.trackId, item.baseBandIndex)
          renderResult({ focus: false, announceChange: true, animate: false })
        })
        foot.appendChild(downBtn)
      } else if (!item.steppedDown) {
        foot.appendChild(el('span', 'jf-quiz-floor-note', 'Primeiro degrau desta trilha'))
      }
      if (item.steppedDown) {
        const resetBtn = el('button', 'jf-quiz-reset-track', 'Voltar ao sugerido')
        resetBtn.type = 'button'
        resetBtn.dataset.resetTrack = item.trackId
        resetBtn.addEventListener('click', () => {
          state.stepsDown = resetTrackStepDown(state.stepsDown, item.trackId)
          renderResult({ focus: false, announceChange: true, animate: false })
        })
        foot.appendChild(resetBtn)
      }
      card.appendChild(foot)
      tracksEl.appendChild(card)
    }

    // Escada dos degraus que faltam
    clearNode(ladderEl)
    if (result.goalReached) {
      ladderTitleEl.textContent = `Seu caminho até ${result.goal.label}`
      ladderSubEl.textContent = 'Todos os pré-requisitos dessa meta já entram como base pelos seus números.'
      const doneRow = el('li', 'jf-quiz-ladder-done', `Você já passa de ${result.goal.label}. Próximo passo na trilha: ${destSkill?.name ?? ''}.`)
      ladderEl.appendChild(doneRow)
    } else {
      ladderTitleEl.textContent = `Seu caminho até ${result.goal.label}`
      const degrausTxt = remainingCount === 1 ? '1 degrau' : `${remainingCount} degraus`
      ladderSubEl.textContent = `${degrausTxt} em ordem de nível. Os que já têm guia público abrem direto daqui.`

      result.remaining.forEach((skillId, idx) => {
        const skill = index.skillsById.get(skillId)
        if (!skill) return
        const li = el('li', idx === 0 ? 'jf-quiz-ladder-item jf-quiz-ladder-item--next' : 'jf-quiz-ladder-item')
        li.appendChild(el('span', 'jf-quiz-ladder-num', String(idx + 1)))

        const content = el('div', 'jf-quiz-ladder-content')
        const head = el('div', 'jf-quiz-ladder-row')
        if (skill.path) {
          const link = el('a', 'jf-quiz-ladder-link', skill.name)
          link.href = skill.path
          head.appendChild(link)
        } else {
          head.appendChild(el('span', 'jf-quiz-ladder-name', skill.name))
        }
        if (idx === 0) {
          head.appendChild(el('span', 'jf-quiz-tag', 'Próximo'))
        }
        content.appendChild(head)

        const detail = el('p', 'jf-quiz-ladder-meta', `Nível ${skill.tier} · ${skill.criterion}`)
        content.appendChild(detail)
        li.appendChild(content)
        ladderEl.appendChild(li)
      })
    }

    if (animate) {
      replayAnimation(resultViewEl, 'jf-quiz-reveal')
    }
    if (focus) {
      focusHeading(pageTitleEl)
    }
    if (announceChange) {
      const summary = result.goalReached
        ? `Você já passa de ${result.goal.label}. Próximo degrau sugerido: ${destSkill?.name ?? ''}.`
        : `${remainingCount === 1 ? 'Falta 1 degrau' : `Faltam ${remainingCount} degraus`} até ${result.goal.label}. Primeiro degrau: ${destSkill?.name ?? ''}.`
      announce(summary)
    }
  }

  function nudge(delta) {
    const q = currentQuestion()
    const parsed = parseAnswer(q.key, state.raw[q.key])
    const base = parsed.ok ? parsed.value : 0
    const next = Math.max(0, Math.min(q.max, base + delta))
    state.raw[q.key] = String(next)
    inputEl.value = String(next)
    showError(null)
    syncShortcuts(q, state.raw[q.key])
    replayAnimation(inputEl, 'jf-quiz-bump')
  }

  decBtn.addEventListener('click', () => nudge(-currentQuestion().step))
  incBtn.addEventListener('click', () => nudge(currentQuestion().step))

  inputEl.addEventListener('input', () => {
    const q = currentQuestion()
    state.raw[q.key] = inputEl.value
    const parsed = parseAnswer(q.key, inputEl.value)
    if (parsed.ok) showError(null)
    syncShortcuts(q, inputEl.value)
  })

  inputEl.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      nudge(currentQuestion().step)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      nudge(-currentQuestion().step)
    }
  })

  backBtn.addEventListener('click', () => {
    if (state.step <= 0) return
    state.step -= 1
    renderStep({ focus: true, dir: 'back' })
  })

  formEl.addEventListener('submit', (event) => {
    event.preventDefault()
    const q = currentQuestion()
    const parsed = parseAnswer(q.key, inputEl.value)
    if (!parsed.ok) {
      showError(parsed.error)
      inputEl.focus({ preventScroll: true })
      return
    }
    state.raw[q.key] = String(parsed.value)
    if (state.step < TOTAL_STEPS - 1) {
      state.step += 1
      renderStep({ focus: true, dir: 'forward' })
    } else {
      state.stepsDown = {}
      state.trackedThisRun = false
      renderResult({ focus: true, announceChange: true, animate: true })
    }
  })

  for (const btn of restartBtns) {
    btn.addEventListener('click', () => {
      state.step = 0
      state.stepsDown = {}
      renderStep({ focus: true, dir: 'back' })
    })
  }

  // Liga o modo interativo e esconde o aviso sem JS.
  if (nojsEl) nojsEl.hidden = true
  stageEl.hidden = false
  renderStep({ focus: false })
}

for (const root of document.querySelectorAll('[data-quiz]')) {
  initQuiz(root)
}
