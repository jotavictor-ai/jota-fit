// Moldura HTML de toda página pública do Explorer (/calistenia/). Dono: frente GERADOR.
// Page (contrato em .agent-context/FROZEN.md):
// { path, pageKey, title, description, body, scripts?, jsonLd?, breadcrumb?, ogType?, ogImage?, stickyCta? }
import { escapeHtml } from './html.mjs'

const PRIMARY_FONT_HREF = '/calistenia/assets/fonts/dm-sans-latin-wght-normal.woff2'
const DISCLAIMER = 'Conteúdo educativo, igual para todos. Não substitui acompanhamento profissional.'

function safeJsonLd(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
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
  const robots = ctx.indexable ? 'index,follow' : 'noindex,nofollow'
  const canonical = ctx.absolute(page.path)
  const ogType = page.ogType ?? (page.pageKey === 'inicio' ? 'website' : 'article')
  const ogImage = page.ogImage
    ? `<meta property="og:image" content="${escapeHtml(ctx.absolute(page.ogImage))}">`
    : ''

  const jsonLdItems = Array.isArray(page.jsonLd) ? page.jsonLd.filter(Boolean) : []
  const jsonLdTags = jsonLdItems
    .map((item) => `<script type="application/ld+json">${safeJsonLd(item)}</script>`)
    .join('')

  const scriptNames = [...new Set(page.scripts ?? [])]
  const scriptTags = scriptNames
    .filter((name) => ctx.assets?.scripts?.[name])
    .map((name) => `<script type="module" src="${escapeHtml(ctx.assets.scripts[name])}"></script>`)
    .join('')

  const measurementAttrs = ctx.measurement
    ? ` data-measurement-project="${escapeHtml(ctx.measurement.projectId)}" data-measurement-key="${escapeHtml(ctx.measurement.apiKey)}"`
    : ''

  const bodyClass = page.stickyCta ? 'jf-gen-body jf-gen-has-sticky-cta' : 'jf-gen-body'
  const homePath = ctx.path()
  const hubPath = ctx.path(ctx.site.hub.slug)
  const quizPath = ctx.path('descubra-seu-degrau')
  const aboutPath = ctx.path('sobre')

  const isHome = page.pageKey === 'inicio'
  const isHub = page.pageKey === 'hub'
  const isQuiz = page.pageKey === 'teste'
  const isAbout = page.pageKey === 'sobre'

  const breadcrumb = renderBreadcrumb(page.breadcrumb)
  const content = unwrapOuterMain(page.body)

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
<header class="jf-gen-header">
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
</header>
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
      <a href="${escapeHtml(hubPath)}"${isHub ? ' aria-current="page"' : ''}>Parada de mão</a>
      <a href="${escapeHtml(quizPath)}"${isQuiz ? ' aria-current="page"' : ''}>Teste de 1 min</a>
      <a href="${escapeHtml(aboutPath)}"${isAbout ? ' aria-current="page"' : ''}>Sobre</a>
    </nav>
  </div>
</footer>
</body>
</html>`
}
