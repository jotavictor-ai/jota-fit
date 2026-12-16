// /calistenia/nao-encontrado/: o Hosting serve esta página para qualquer endereço de /calistenia que não existe
// (rewrite no firebase.json, antes do rewrite do app). Nunca entra no sitemap nem vai para o Google.
import { escapeHtml } from '../html.mjs'
import { ARROW_SVG } from '../layout.mjs'

export function render(ctx) {
  const hubPath = ctx.path(ctx.site.hub.slug)
  const body = `<article class="jf-gen-about jf-gen-enter">
  <header class="jf-gen-page-hero">
    <p class="jf-eyebrow">Página não encontrada</p>
    <h1 class="jf-h1">Esse endereço não existe</h1>
    <p class="jf-lead">O link pode ter mudado ou ter sido digitado com algum erro. O mapa continua aqui.</p>
  </header>
  <div class="jf-gen-about-cta">
    <a class="jf-btn" href="${escapeHtml(ctx.path())}">Ir para o mapa da calistenia ${ARROW_SVG}</a>
    <a class="jf-btn jf-btn--ghost" href="${escapeHtml(hubPath)}">Ver a escada da parada de mão</a>
  </div>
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
