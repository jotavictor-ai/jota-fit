// Moldura HTML de toda página do Explorer. FUNDAÇÃO (A.N.A.): versão mínima. Dono depois: frente do gerador.
// Page (contrato em .agent-context/FROZEN.md): { path, title, description, body, scripts?, jsonLd?, pageKey }
import { escapeHtml } from './html.mjs'

export function renderLayout(ctx, page) {
  const robots = ctx.indexable ? 'index,follow' : 'noindex,nofollow'
  const scripts = (page.scripts ?? []).map((name) => `<script type="module" src="${ctx.assets.scripts[name]}"></script>`).join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${escapeHtml(page.title)}</title><meta name="description" content="${escapeHtml(page.description)}"><meta name="robots" content="${robots}"><link rel="canonical" href="${ctx.absolute(page.path)}"><link rel="stylesheet" href="${ctx.assets.style}">${scripts}</head><body data-page="${escapeHtml(page.pageKey ?? '')}">${page.body}</body></html>`
}
