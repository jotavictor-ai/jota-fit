/* global window, document, localStorage, fetch, URL, URLSearchParams, IntersectionObserver */
// Origem da 1a visita (localStorage), contagem anonima (Firestore REST :commit, sem cookie)
// e melhorias progressivas do Explorer (video sob demanda e revelacao no hub). Dono: frente GERADOR.

export const STORAGE_KEY = 'jf.explorer.v1'
export const EVENTS = new Set(['visita', 'clique', 'teste'])
export const CHANNELS = new Set(['qr', 'instagram', 'google', 'direto', 'outro'])

const PAGE_KEY_RE = /^[a-z0-9-]{1,60}$/
const CAMPAIGN_SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
const MAX_CAMPAIGN_LEN = 40
const GOOGLE_HOST_RE = /^(?:[a-z0-9-]+\.)*google\.(?:com(?:\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2,3})$/i

export function normalizeCampaign(value) {
  if (typeof value !== 'string') return null
  const clean = value.trim().toLowerCase()
  if (clean.length < 1 || clean.length > MAX_CAMPAIGN_LEN) return null
  return CAMPAIGN_SLUG_RE.test(clean) ? clean : null
}

export function detectChannel({ search = '', referrer = '' } = {}) {
  const params = new URLSearchParams(search)
  const origem = (params.get('origem') ?? '').trim()
  const qrMatch = origem.match(/^qr-(.+)$/i)
  if (qrMatch) {
    const campaign = normalizeCampaign(qrMatch[1])
    return campaign ? { channel: 'qr', campaign } : { channel: 'qr' }
  }

  const utmSource = (params.get('utm_source') ?? '').trim().toLowerCase()
  if (utmSource === 'instagram' || utmSource === 'ig') {
    return { channel: 'instagram' }
  }

  const ref = String(referrer ?? '').trim()
  if (!ref) return { channel: 'direto' }

  try {
    const host = new URL(ref).hostname.toLowerCase()
    if (GOOGLE_HOST_RE.test(host)) return { channel: 'google' }
  } catch {
    return { channel: 'outro' }
  }
  return { channel: 'outro' }
}

export function fortalezaDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Fortaleza',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const get = (type) => parts.find((part) => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function buildCommitUrl({ projectId, apiKey }) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents:commit?key=${encodeURIComponent(apiKey)}`
}

export function buildCommitBody({ projectId, date, event, page, channel, campaign } = {}) {
  if (!projectId || !EVENTS.has(event) || !CHANNELS.has(channel) || !PAGE_KEY_RE.test(page ?? '')) {
    return null
  }
  const hasCampaign = campaign !== undefined && campaign !== null && campaign !== ''
  if (hasCampaign) {
    if (
      channel !== 'qr'
      || typeof campaign !== 'string'
      || campaign.length > MAX_CAMPAIGN_LEN
      || !CAMPAIGN_SLUG_RE.test(campaign)
    ) {
      return null
    }
  }
  const docId = hasCampaign
    ? `${date}_${event}_${page}_${channel}_${campaign}`
    : `${date}_${event}_${page}_${channel}`
  const fields = {
    date: { stringValue: date },
    event: { stringValue: event },
    page: { stringValue: page },
    channel: { stringValue: channel },
    ...(hasCampaign ? { campaign: { stringValue: campaign } } : {}),
  }
  const fieldPaths = hasCampaign
    ? ['date', 'event', 'page', 'channel', 'campaign']
    : ['date', 'event', 'page', 'channel']
  return {
    writes: [
      {
        update: {
          name: `projects/${projectId}/databases/(default)/documents/explorerStats/${docId}`,
          fields,
        },
        updateMask: {
          fieldPaths,
        },
        updateTransforms: [
          {
            fieldPath: 'count',
            increment: { integerValue: '1' },
          },
        ],
      },
    ],
  }
}

export function recordFirstOrigin(storage, { storageKey = STORAGE_KEY, search = '', referrer = '', page = '', now = new Date() } = {}) {
  let existing = {}
  try {
    const raw = storage?.getItem?.(storageKey)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') existing = parsed
    }
  } catch {
    existing = {}
  }

  if (existing.origin && typeof existing.origin === 'object' && CHANNELS.has(existing.origin.channel)) {
    return existing.origin
  }

  const detected = detectChannel({ search, referrer })
  const origin = {
    channel: detected.channel,
    page,
    ...(detected.campaign ? { campaign: detected.campaign } : {}),
    at: now.toISOString(),
  }

  try {
    storage?.setItem?.(storageKey, JSON.stringify({ ...existing, v: 1, origin }))
  } catch {
    // Armazenamento indisponivel (ex.: modo privado restrito): segue sem falhar.
  }
  return origin
}

export function sendStat({ measurement, event, page, channel, campaign, now = new Date(), fetchImpl = typeof fetch === 'function' ? fetch : null }) {
  if (!measurement?.projectId || !measurement?.apiKey || !fetchImpl) return false
  const date = fortalezaDate(now)
  const body = buildCommitBody({ projectId: measurement.projectId, date, event, page, channel, campaign })
  if (!body) return false

  try {
    const req = fetchImpl(buildCommitUrl(measurement), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    })
    if (req && typeof req.catch === 'function') req.catch(() => {})
    return true
  } catch {
    return false
  }
}

function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function initLazyLoops() {
  const videos = [...document.querySelectorAll('video[data-loop-src]')]
  if (!videos.length) return
  const reduced = prefersReducedMotion()

  const attachSource = (video) => {
    const src = video.dataset.loopSrc
    if (src && !video.getAttribute('src')) {
      video.setAttribute('src', src)
    }
  }

  // Sem barra de controles (o loop é demonstração): um toque, Enter ou Espaço pausa e retoma.
  const toggle = (video) => {
    attachSource(video)
    if (video.paused) {
      const playPromise = video.play()
      if (playPromise && typeof playPromise.catch === 'function') playPromise.catch(() => {})
    } else {
      video.pause()
    }
  }
  for (const video of videos) {
    video.addEventListener('focus', () => attachSource(video), { once: true })
    video.addEventListener('click', () => toggle(video))
    video.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      toggle(video)
    })
  }

  if (typeof IntersectionObserver !== 'function') return

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const video = entry.target
      if (entry.isIntersecting) {
        attachSource(video)
        if (!reduced) {
          const playPromise = video.play()
          if (playPromise && typeof playPromise.catch === 'function') playPromise.catch(() => {})
        }
      } else {
        video.pause()
      }
    }
  }, { threshold: 0.25 })

  for (const video of videos) observer.observe(video)
}

function initStepReveal() {
  const steps = [...document.querySelectorAll('[data-step-reveal]')]
  if (!steps.length || prefersReducedMotion() || typeof IntersectionObserver !== 'function') return

  const fold = window.innerHeight * 0.92
  const pending = new Set()
  for (const step of steps) {
    if (step.getBoundingClientRect().top > fold) {
      step.classList.add('jf-gen-reveal-pending')
      pending.add(step)
    }
  }
  if (!pending.size) return

  const reveal = (el, delayMs) => {
    if (!pending.has(el)) return
    pending.delete(el)
    el.style.transitionDelay = `${delayMs}ms`
    el.classList.remove('jf-gen-reveal-pending')
    el.classList.add('jf-gen-reveal-in')
    observer.unobserve(el)
  }

  const revealPassed = () => {
    if (!pending.size) return
    const limit = window.innerHeight * 1.04
    let batch = 0
    for (const el of [...pending]) {
      if (el.getBoundingClientRect().top <= limit) {
        reveal(el, Math.min(batch * 35, 140))
        batch += 1
      }
    }
    if (!pending.size) {
      window.removeEventListener('scroll', revealPassed)
      window.removeEventListener('resize', revealPassed)
    }
  }

  const observer = new IntersectionObserver((entries) => {
    let batch = 0
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      reveal(entry.target, Math.min(batch * 35, 140))
      batch += 1
    }
    revealPassed()
  }, { rootMargin: '0px 0px -24px 0px', threshold: 0.05 })

  for (const step of pending) observer.observe(step)
  window.addEventListener('scroll', revealPassed, { passive: true })
  window.addEventListener('resize', revealPassed, { passive: true })
}

export function bootExplorerClient() {
  const body = document.body
  if (!body) return

  const page = body.dataset.page ?? ''
  const storageKey = body.dataset.storageKey || STORAGE_KEY
  const projectId = body.dataset.measurementProject || ''
  const apiKey = body.dataset.measurementKey || ''
  const measurement = projectId && apiKey ? { projectId, apiKey } : null

  const search = window.location?.search ?? ''
  const referrer = document.referrer ?? ''
  const origin = recordFirstOrigin(typeof localStorage !== 'undefined' ? localStorage : null, {
    storageKey,
    search,
    referrer,
    page,
  })

  const explicit = detectChannel({ search, referrer: '' })
  const channel = explicit.channel === 'qr' || explicit.channel === 'instagram' ? explicit.channel : origin.channel
  const campaign = channel === 'qr'
    ? normalizeCampaign(explicit.channel === 'qr' ? explicit.campaign : origin.campaign)
    : undefined

  const track = (event) => sendStat({ measurement, event, page, channel, campaign })
  window.jfTrack = track

  track('visita')

  document.addEventListener('click', (event) => {
    const target = event.target
    if (target && typeof target.closest === 'function' && target.closest('[data-cta]')) {
      track('clique')
    }
  })

  initLazyLoops()
  initStepReveal()
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootExplorerClient, { once: true })
  } else {
    bootExplorerClient()
  }
}
