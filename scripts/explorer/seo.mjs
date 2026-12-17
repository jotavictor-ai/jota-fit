// SEO técnico do Explorer: meta robots, JSON-LD verdadeiro e visível, sitemap.xml, robots.txt e X-Robots-Tag.
// Dono: frente GERADOR.
export const VIDEO_UPLOAD_DATE = '2026-12-05T00:00:00-03:00'
export const EXPLORER_ROBOTS_SOURCE = '/calistenia{,/**}'
export const EXPLORER_NOINDEX_VALUE = 'noindex, nofollow'

const PAGE_KEY_RE = /^[a-z0-9-]{1,60}$/

function escapeXml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
  })[char])
}

export function robotsMeta(ctx) {
  return ctx.indexable ? 'index,follow' : 'noindex,nofollow'
}

export function resolveBreadcrumb(ctx, page) {
  if (Array.isArray(page.breadcrumb) && page.breadcrumb.length) return page.breadcrumb
  if (page.pageKey === 'inicio') return [{ name: 'Início', path: ctx.path() }]
  const label = String(page.title ?? page.pageKey ?? '').split(':')[0].split('|')[0].trim()
  return [
    { name: 'Início', path: ctx.path() },
    { name: label || page.pageKey, path: page.path },
  ]
}

export function breadcrumbJsonLd(ctx, items) {
  if (!Array.isArray(items) || items.length < 2) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: ctx.absolute(item.path),
    })),
  }
}

export function videoJsonLd(ctx, skill, description) {
  if (!skill?.media?.loop || !skill?.media?.poster) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: skill.name,
    description: description ?? `Demonstração em loop de ${skill.name}: ${skill.cues?.[0] ?? skill.criterion}`,
    thumbnailUrl: ctx.absolute(`/${skill.media.poster}`),
    contentUrl: ctx.absolute(`/${skill.media.loop}`),
    uploadDate: VIDEO_UPLOAD_DATE,
    inLanguage: 'pt-BR',
  }
}

export function authorPersonJsonLd(ctx) {
  const name = ctx.site.author?.name ?? 'João Victor'
  const instagram = ctx.site.author?.instagram
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name,
    url: ctx.absolute(ctx.path('sobre')),
    ...(instagram ? { sameAs: [`https://instagram.com/${instagram}`] } : {}),
    description: 'Autor que percorreu as progressões de calistenia na prática e organiza o mapa público do Jota Fit.',
  }
}

export function pageJsonLd(ctx, page, breadcrumb = resolveBreadcrumb(ctx, page)) {
  const list = []
  const crumbLd = breadcrumbJsonLd(ctx, breadcrumb)
  if (crumbLd) list.push(crumbLd)
  if (Array.isArray(page.jsonLd)) {
    for (const item of page.jsonLd) {
      if (item) list.push(item)
    }
  }
  return list
}

export function serializeJsonLd(items) {
  return (items ?? [])
    .filter(Boolean)
    .map((item) => `<script type="application/ld+json">${JSON.stringify(item).replace(/</g, '\\u003c')}</script>`)
    .join('\n')
}

// Sitemap contém apenas páginas de valor de produção (sobre, nao-encontrado e páginas só de prévia ficam fora).
export function isSitemapPage(page, ctx = null) {
  const key = page?.pageKey ?? ''
  if (page?.noindex || ctx?.previaOnlyPageKeys?.has(key)) return false
  if (key === 'inicio' || key === 'hub' || key.startsWith('hub-') || key === 'teste') return true
  return key.startsWith('skill-') || key.startsWith('trilha-') || key.startsWith('musculo-')
}

export function renderSitemapXml(ctx, pages) {
  const urls = pages
    .filter((page) => isSitemapPage(page, ctx))
    .map((page) => `  <url><loc>${escapeXml(ctx.absolute(page.path))}</loc></url>`)
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

// Não bloqueia o app nem os rastreadores de IA; cita o sitemap somente quando indexable = true.
export function renderRobotsTxt(ctx) {
  const lines = ['User-agent: *', 'Allow: /']
  if (ctx.indexable) {
    lines.push('', `Sitemap: ${ctx.absolute(ctx.path('sitemap.xml')).replace(/\/$/, '')}`)
  }
  return `${lines.join('\n')}\n`
}

export function explorerXRobotsRule(ctx) {
  if (ctx.indexable) return null
  return {
    source: EXPLORER_ROBOTS_SOURCE,
    headers: [{ key: 'X-Robots-Tag', value: EXPLORER_NOINDEX_VALUE }],
  }
}

export function applyIndexableToHosting(hostingConfig, ctx) {
  const headers = (hostingConfig?.headers ?? []).filter(
    (entry) => !(entry.source?.startsWith('/calistenia') && entry.headers?.some((h) => h.key.toLowerCase() === 'x-robots-tag')),
  )
  const rule = explorerXRobotsRule(ctx)
  if (rule) headers.push(rule)
  return { ...hostingConfig, headers }
}

export function hostingHasExplorerNoindex(hostingConfig) {
  return (hostingConfig?.headers ?? []).some(
    (entry) =>
      entry.source?.startsWith('/calistenia') &&
      entry.headers?.some((h) => h.key.toLowerCase() === 'x-robots-tag' && /noindex/i.test(h.value)),
  )
}

export function validatePagesSeo(pages) {
  const problems = []
  const titles = new Map()
  const descriptions = new Map()
  const keys = new Set()
  const paths = new Set()

  for (const page of pages) {
    if (!page.path?.startsWith('/calistenia/') || !page.path.endsWith('/')) {
      problems.push(`caminho inválido: ${page.path}`)
    }
    if (paths.has(page.path)) problems.push(`caminho duplicado: ${page.path}`)
    paths.add(page.path)

    if (!PAGE_KEY_RE.test(page.pageKey ?? '')) problems.push(`pageKey inválido em ${page.path}: ${page.pageKey}`)
    if (keys.has(page.pageKey)) problems.push(`pageKey duplicado: ${page.pageKey}`)
    keys.add(page.pageKey)

    const title = String(page.title ?? '').trim()
    const desc = String(page.description ?? '').trim()
    if (!title) problems.push(`título vazio em ${page.path}`)
    else if (titles.has(title)) problems.push(`título repetido em ${page.path} e ${titles.get(title)}`)
    else titles.set(title, page.path)

    if (!desc) problems.push(`descrição vazia em ${page.path}`)
    else if (descriptions.has(desc)) problems.push(`descrição repetida em ${page.path} e ${descriptions.get(desc)}`)
    else descriptions.set(desc, page.path)
  }

  if (problems.length) throw new Error(`Explorer SEO: ${problems.join('; ')}`)
}
