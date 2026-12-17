// /calistenia/sobre/. Dono: frente GERADOR.
import { escapeHtml } from '../html.mjs'
import { ARROW_SVG, hubOfPhrase } from '../layout.mjs'
import { authorPersonJsonLd } from '../seo.mjs'

export function render(ctx) {
  const authorName = ctx.site.author?.name ?? 'João Victor'
  const instagram = ctx.site.author?.instagram ?? 'jotav.fit'
  const pagePath = ctx.path('sobre')
  const hubs = ctx.hubs?.length ? ctx.hubs : [{ ...ctx.site.hub, pageKey: 'hub' }]
  const hubPath = ctx.path(hubs[0].slug)
  const ctaBlock = hubs.length > 1
    ? `<div class="jf-gen-about-cta jf-gen-about-cta--multi">
    ${hubs.map((hub, index) => (index === 0
      ? `<a class="jf-btn" href="${escapeHtml(ctx.path(hub.slug))}">Explorar a escada ${escapeHtml(hubOfPhrase(hub))} ${ARROW_SVG}</a>`
      : `<a class="jf-btn jf-btn--ghost" href="${escapeHtml(ctx.path(hub.slug))}">Ver a escada ${escapeHtml(hubOfPhrase(hub))}</a>`)).join('\n    ')}
  </div>`
    : `<div class="jf-gen-about-cta">
    <a class="jf-btn" href="${escapeHtml(hubPath)}">Explorar a escada da parada de mão ${ARROW_SVG}</a>
  </div>`

  const body = `<article class="jf-gen-about jf-gen-enter">
  <header class="jf-gen-page-hero">
    <h1 class="jf-h1">Sobre este mapa</h1>
    <p class="jf-lead">Quem organiza as progressões de calistenia do Jota Fit, como usar o conteúdo e o que esta página guarda no seu aparelho.</p>
  </header>

  <section class="jf-gen-about-block" aria-labelledby="sobre-autor">
    <h2 id="sobre-autor" class="jf-h2">Quem organiza</h2>
    <p><strong>${escapeHtml(authorName)}</strong> (<a class="jf-gen-inline-link" href="https://instagram.com/${escapeHtml(instagram)}" target="_blank" rel="noopener noreferrer">@${escapeHtml(instagram)}</a>) percorreu essas progressões na prática e organiza este mapa a partir da própria experiência de treino na calistenia.</p>
    <p>Ele participa aqui como autor que fez o caminho e documentou os degraus no Jota Fit, nunca como profissional de saúde ou de educação física habilitado.</p>
  </section>

  <section class="jf-gen-about-block" aria-labelledby="sobre-educativo">
    <h2 id="sobre-educativo" class="jf-h2">Conteúdo educativo</h2>
    <p>Tudo neste mapa é conteúdo educativo, igual para todos. As páginas mostram critérios gerais de progressão, dicas de execução e erros comuns para consulta aberta.</p>
    <p>Este mapa não avalia a sua execução, não monta treino individual e não substitui acompanhamento profissional.</p>
  </section>

  <section class="jf-gen-about-block" aria-labelledby="sobre-dados">
    <h2 id="sobre-dados" class="jf-h2">O que esta página guarda</h2>
    <p>No seu próprio aparelho, o navegador guarda só duas coisas: de onde você chegou na primeira visita e o resultado do teste de 1 minuto. Nada disso sai do aparelho antes do cadastro.</p>
    <p>Se você criar uma conta no Jota Fit, ela guarda de onde veio a sua primeira visita (Google, Instagram, QR Code ou acesso direto), a página por onde você entrou e, se você fez o teste, as suas respostas e o degrau de cada trilha. Isso serve para saber quais páginas ajudam mais e para abrir o app no seu degrau. Se a conta já existia antes, só o resultado do teste é guardado.</p>
    <p>Para saber quais guias ajudam mais, registramos uma contagem anônima de visitas, cliques nos botões e conclusões do teste, sem cookie de rastreamento e sem nenhum dado pessoal.</p>
  </section>

  <section class="jf-gen-about-block" aria-labelledby="sobre-licencas">
    <h2 id="sobre-licencas" class="jf-h2">Créditos e licenças</h2>
    <p>O mapa muscular exibido nas páginas públicas usa a biblioteca react-body-highlighter, distribuída sob licença MIT.</p>
  </section>

  ${ctaBlock}
</article>`

  return [{
    path: pagePath,
    pageKey: 'sobre',
    title: 'Sobre o mapa de calistenia | Jota Fit',
    description: `Quem organiza o mapa público de calistenia do Jota Fit (${authorName}), aviso educativo e como funciona a medição anônima sem cookie.`,
    ogType: 'article',
    breadcrumb: [
      { name: 'Início', path: ctx.path() },
      { name: 'Sobre', path: pagePath },
    ],
    jsonLd: [authorPersonJsonLd(ctx)],
    body,
    scripts: ['track'],
  }]
}
