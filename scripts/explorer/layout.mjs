// Moldura HTML de toda página pública do Explorer (/calistenia/). Dono: frente GERADOR.
// Page (contrato em .agent-context/FROZEN.md):
// { path, pageKey, title, description, body, scripts?, jsonLd?, breadcrumb?, ogType?, ogImage?, stickyCta? }
import { escapeHtml, skillCardAttrs } from './html.mjs'
import { pageJsonLd, resolveBreadcrumb, robotsMeta, serializeJsonLd } from './seo.mjs'

const PRIMARY_FONT_HREF = '/calistenia/assets/fonts/dm-sans-latin-wght-normal.woff2'
const DISCLAIMER = 'Conteúdo educativo, igual para todos. Não substitui acompanhamento profissional.'

export const CHEVRON_SVG = '<svg class="jf-gen-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>'
export const ARROW_SVG = '<svg class="jf-gen-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 5 7 7-7 7"/></svg>'

export function formatTarget(skill) {
  const target = skill?.target
  if (!target) return ''
  const unit = skill.kind === 'hold' ? ' s' : ''
  const perSide = target.perSide ? ' cada lado' : ''
  if (target.sets > 1) return `${target.sets} × ${target.value}${unit}${perSide}`
  return `${target.value}${unit}${perSide}`
}

export function formatGoalTarget(skill) {
  const target = skill?.target
  if (!target) return ''
  if (skill.kind === 'reps' && !(target.sets > 1) && !target.perSide) {
    return target.value === 1 ? '1 rep' : `${target.value} reps`
  }
  return formatTarget(skill)
}

export function hubShortLabel(hub) {
  if (!hub) return ''
  if (hub.shortTitle) return hub.shortTitle
  const stripped = String(hub.title ?? '').replace(/^Primeir[ao]\s+/i, '').trim()
  if (!stripped) return String(hub.title ?? '')
  return stripped[0].toUpperCase() + stripped.slice(1)
}

export function hubOfPhrase(hub) {
  const raw = String(hub?.title ?? '').trim()
  const lower = hubShortLabel(hub).toLowerCase()
  const prep = /^Primeira\s+/i.test(raw) ? 'da' : 'do'
  return `${prep} ${lower}`
}

export function distinctCommunityName(skill) {
  if (!skill?.communityName) return ''
  return skill.communityName.trim().toLowerCase() === skill.name.trim().toLowerCase() ? '' : skill.communityName
}

export function renderPoseSlot(ctx, skill, { state = 'disponivel', size = 64, idSuffix = '', variant = 'thumb' } = {}) {
  const svg = ctx.poseSvg(skill.id, { state, size, idSuffix })
  if (svg) {
    return `<div class="jf-gen-pose-slot jf-gen-pose-slot--${variant} jf-gen-pose-state--${state}" data-pose-slot="${escapeHtml(skill.id)}">${svg}</div>`
  }
  const target = formatTarget(skill)
  if (variant === 'hero') {
    const primary = (skill.muscles?.primary ?? []).map((key) => ctx.muscleLabel(key)).join(' · ')
    return `<div class="jf-gen-pose-slot jf-gen-pose-slot--hero jf-gen-pose-slot--fallback" data-pose-slot="${escapeHtml(skill.id)}" aria-label="Resumo técnico de ${escapeHtml(skill.name)}">
      <div class="jf-gen-plaque-top">
        <span class="jf-gen-plaque-tier">Nível ${escapeHtml(skill.tier)}</span>
        <span class="jf-gen-plaque-kind">${skill.kind === 'hold' ? 'Isometria' : 'Repetições'}</span>
      </div>
      <div class="jf-gen-plaque-num">${escapeHtml(target || `N${skill.tier}`)}</div>
      <p class="jf-gen-plaque-sub">${escapeHtml(primary || 'Calistenia')}</p>
    </div>`
  }
  return `<div class="jf-gen-pose-slot jf-gen-pose-slot--${variant} jf-gen-pose-slot--fallback" data-pose-slot="${escapeHtml(skill.id)}" aria-hidden="true">
    <span class="jf-gen-tier-code">N${escapeHtml(skill.tier)}</span>
  </div>`
}

export function renderSkillCard(ctx, skill, { idPrefix = 'card' } = {}) {
  const href = ctx.skillPath(skill.id)
  const comm = distinctCommunityName(skill)
  const equip = (skill.equipment ?? []).map((key) => ctx.equipmentLabel(key)).join(' · ')
  const figure = renderPoseSlot(ctx, skill, { state: 'disponivel', size: 68, idSuffix: `-${idPrefix}-${skill.id}`, variant: 'thumb' })
  return `<li class="jf-gen-skill-item" ${skillCardAttrs(skill)}>
    <a class="jf-card jf-gen-skill-card" href="${escapeHtml(href)}">
      ${figure}
      <div class="jf-gen-skill-body">
        <div class="jf-gen-skill-head">
          <h3 class="jf-gen-skill-name">${escapeHtml(skill.name)}</h3>
          ${comm ? `<p class="jf-gen-skill-comm">${escapeHtml(comm)}</p>` : ''}
        </div>
        <p class="jf-gen-skill-criterion">${escapeHtml(skill.criterion)}</p>
        <div class="jf-gen-skill-meta">
          <span class="jf-gen-meta-level">Nível ${escapeHtml(skill.tier)}</span>
          ${equip ? `<span class="jf-gen-meta-dot" aria-hidden="true">·</span><span>${escapeHtml(equip)}</span>` : ''}
        </div>
      </div>
      ${CHEVRON_SVG}
    </a>
  </li>`
}

function renderBreadcrumb(items) {
  if (!Array.isArray(items) || items.length < 2) return ''
  const rows = items.map((item, index) => {
    const isLast = index === items.length - 1
    if (isLast) return `<li class="jf-gen-crumb-item"><span aria-current="page">${escapeHtml(item.name)}</span></li>`
    return `<li class="jf-gen-crumb-item"><a href="${escapeHtml(item.path)}">${escapeHtml(item.name)}</a></li>`
  }).join('')
  return `<nav class="jf-gen-crumb" aria-label="Caminho da página"><ol class="jf-gen-crumb-list">${rows}</ol></nav>`
}

function unwrapOuterMain(html) {
  return String(html ?? '').replace(/^\s*<main\b[^>]*>([\s\S]*)<\/main>\s*$/i, '$1')
}

export function renderLayout(ctx, page) {
  // A página de "não encontrado" nunca vai para o Google, nem com o interruptor ligado.
  const robots = page.noindex ? 'noindex,nofollow' : robotsMeta(ctx)
  const canonical = ctx.absolute(page.path)
  const ogType = page.ogType ?? (page.pageKey === 'inicio' ? 'website' : 'article')
  // Cartão de compartilhamento gerado por scripts/explorer/og-cards.mjs (public/media/og/<pageKey>.jpg).
  const ogPath = ctx.ogCards?.has(page.pageKey) ? `/media/og/${page.pageKey}.jpg` : page.ogImage
  const ogImage = ogPath
    ? `<meta property="og:image" content="${escapeHtml(ctx.absolute(ogPath))}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`
    : ''

  const breadcrumbItems = resolveBreadcrumb(ctx, page)
  const jsonLdTags = serializeJsonLd(pageJsonLd(ctx, page, breadcrumbItems))

  const scriptNames = [...new Set(page.scripts ?? [])]
  const scriptTags = scriptNames
    .filter((name) => ctx.assets?.scripts?.[name])
    .map((name) => `<script type="module" src="${escapeHtml(ctx.assets.scripts[name])}"></script>`)
    .join('')

  const measurementAttrs = ctx.measurement
    ? ` data-measurement-project="${escapeHtml(ctx.measurement.projectId)}" data-measurement-key="${escapeHtml(ctx.measurement.apiKey)}"`
    : ''

  const bodyClass = page.stickyCta ? 'jf-gen-body jf-gen-has-sticky-cta' : 'jf-gen-body'
  const hubs = ctx.hubs?.length ? ctx.hubs : [{ ...ctx.site.hub, pageKey: 'hub' }]
  const multiHub = hubs.length > 1
  const homePath = ctx.path()
  const hubPath = ctx.path(hubs[0].slug)
  const quizPath = ctx.path('descubra-seu-degrau')
  const aboutPath = ctx.path('sobre')

  const isHome = page.pageKey === 'inicio'
  const isHub = page.pageKey === hubs[0].pageKey
  const isQuiz = page.pageKey === 'teste'
  const isAbout = page.pageKey === 'sobre'

  const breadcrumb = renderBreadcrumb(breadcrumbItems)
  const content = unwrapOuterMain(page.body)

  const headerHtml = multiHub
    ? `<header class="jf-gen-header jf-gen-header--multi">
  <div class="jf-gen-shell jf-gen-header-inner">
    <a class="jf-gen-brand" href="${escapeHtml(homePath)}"${isHome ? ' aria-current="page"' : ''}>
      <span class="jf-gen-brand-mark">Jota Fit</span>
      <span class="jf-gen-brand-tag">Calistenia</span>
    </a>
    <nav class="jf-gen-nav jf-gen-nav--multi" aria-label="Navegação do mapa">
      <div class="jf-gen-hub-links">
        ${hubs.map((hub) => `<a class="jf-gen-nav-link" href="${escapeHtml(ctx.path(hub.slug))}"${page.pageKey === hub.pageKey ? ' aria-current="page"' : ''}>${escapeHtml(hubShortLabel(hub))}</a>`).join('\n        ')}
      </div>
      <a class="jf-gen-nav-link jf-gen-nav-link--accent" href="${escapeHtml(quizPath)}"${isQuiz ? ' aria-current="page"' : ''}>Teste de 1 min</a>
    </nav>
  </div>
</header>`
    : `<header class="jf-gen-header">
  <div class="jf-gen-shell jf-gen-header-inner">
    <a class="jf-gen-brand" href="${escapeHtml(homePath)}"${isHome ? ' aria-current="page"' : ''}>
      <span class="jf-gen-brand-mark">Jota Fit</span>
      <span class="jf-gen-brand-tag">Calistenia</span>
    </a>
    <nav class="jf-gen-nav" aria-label="Navegação do mapa">
      <a class="jf-gen-nav-link" href="${escapeHtml(hubPath)}"${isHub ? ' aria-current="page"' : ''}>Parada de mão</a>
      <a class="jf-gen-nav-link jf-gen-nav-link--accent" href="${escapeHtml(quizPath)}"${isQuiz ? ' aria-current="page"' : ''}>Teste de 1 min</a>
    </nav>
  </div>
</header>`

  const footerHubLinks = multiHub
    ? hubs.map((hub) => `<a href="${escapeHtml(ctx.path(hub.slug))}"${page.pageKey === hub.pageKey ? ' aria-current="page"' : ''}>${escapeHtml(hubShortLabel(hub))}</a>`).join('\n      ')
    : `<a href="${escapeHtml(hubPath)}"${isHub ? ' aria-current="page"' : ''}>Parada de mão</a>`

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0c0c0e">
<meta name="color-scheme" content="dark">
<title>${escapeHtml(page.title)}</title>
<meta name="description" content="${escapeHtml(page.description)}">
<meta name="robots" content="${robots}">
<link rel="canonical" href="${escapeHtml(canonical)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="${PRIMARY_FONT_HREF}" as="font" type="font/woff2" crossorigin>
<meta property="og:type" content="${escapeHtml(ogType)}">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="Jota Fit">
<meta property="og:title" content="${escapeHtml(page.title)}">
<meta property="og:description" content="${escapeHtml(page.description)}">
<meta property="og:url" content="${escapeHtml(canonical)}">
${ogImage}
<link rel="stylesheet" href="${escapeHtml(ctx.assets.style)}">
${jsonLdTags}
${scriptTags}
</head>
<body class="${bodyClass}" data-page="${escapeHtml(page.pageKey ?? '')}" data-storage-key="${escapeHtml(ctx.storageKey)}"${measurementAttrs}>
<a class="jf-sr jf-gen-skip" href="#conteudo">Pular para o conteúdo</a>
${headerHtml}
<main id="conteudo" class="jf-gen-main">
  <div class="jf-gen-shell">
    ${breadcrumb}
    ${content}
  </div>
</main>
<footer class="jf-gen-footer">
  <div class="jf-gen-shell jf-gen-footer-inner">
    <p class="jf-gen-disclaimer">${DISCLAIMER}</p>
    <nav class="jf-gen-footer-nav" aria-label="Links do rodapé">
      <a href="${escapeHtml(homePath)}"${isHome ? ' aria-current="page"' : ''}>Início</a>
      ${footerHubLinks}
      <a href="${escapeHtml(quizPath)}"${isQuiz ? ' aria-current="page"' : ''}>Teste de 1 min</a>
      <a href="${escapeHtml(aboutPath)}"${isAbout ? ' aria-current="page"' : ''}>Sobre</a>
    </nav>
  </div>
</footer>
</body>
</html>`
}
