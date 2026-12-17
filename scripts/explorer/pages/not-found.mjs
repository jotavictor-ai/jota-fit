// /calistenia/nao-encontrado/: o Hosting serve esta página para qualquer endereço de /calistenia que não existe
// (rewrite no firebase.json, antes do rewrite do app). Nunca entra no sitemap nem vai para o Google.
import { escapeHtml } from '../html.mjs'
import { ARROW_SVG, hubOfPhrase } from '../layout.mjs'

export function render(ctx) {
  const hubs = ctx.hubs?.length ? ctx.hubs : [{ ...ctx.site.hub, pageKey: 'hub' }]
  const hubPath = ctx.path(hubs[0].slug)
  const ctaHtml = hubs.length > 1
    ? `<div class="jf-gen-about-cta jf-gen-about-cta--multi">
    <a class="jf-btn" href="${escapeHtml(ctx.path())}">Ir para o mapa da calistenia ${ARROW_SVG}</a>
    ${hubs.map((hub) => `<a class="jf-btn jf-btn--ghost" href="${escapeHtml(ctx.path(hub.slug))}">Ver a escada ${escapeHtml(hubOfPhrase(hub))}</a>`).join('\n    ')}
  </div>`
    : `<div class="jf-gen-about-cta">
    <a class="jf-btn" href="${escapeHtml(ctx.path())}">Ir para o mapa da calistenia ${ARROW_SVG}</a>
    <a class="jf-btn jf-btn--ghost" href="${escapeHtml(hubPath)}">Ver a escada da parada de mão</a>
  </div>`
  const body = `<article class="jf-gen-about jf-gen-enter">
  <header class="jf-gen-page-hero">
    <p class="jf-eyebrow">Página não encontrada</p>
    <h1 class="jf-h1">Esse endereço não existe</h1>
    <p class="jf-lead">O link pode ter mudado ou ter sido digitado com algum erro. O mapa continua aqui.</p>
  </header>
  ${ctaHtml}
</article>`
  return [{
    path: ctx.path('nao-encontrado'),
    pageKey: 'nao-encontrado',
    title: 'Página não encontrada | Jota Fit',
    description: 'Esse endereço do mapa de calistenia não existe. Volte para o início do mapa.',
    noindex: true,
    body,
    scripts: ['track'],
  }]
}
