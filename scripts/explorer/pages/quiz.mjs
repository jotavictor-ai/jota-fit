// /calistenia/descubra-seu-degrau/ (teste de 1 minuto). Dono: frente TESTE.
// Contrato (FROZEN.md #1): body sem main/header/footer; poses pré-renderizadas no build em <template>.
import { escapeHtml } from '../html.mjs'
import { hubOfPhrase } from '../layout.mjs'
import { QUIZ_QUESTIONS, buildQuizPayload } from '../../../src/lib/explorer/placement.js'

function safeJsonScript(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/-->/g, '--\\>')
}

function renderPoseTemplates(ctx, skills) {
  const templates = []
  for (const skill of skills) {
    const svg = ctx.poseSvg(skill.id, { state: 'disponivel', size: 112, idSuffix: `-quiz-${skill.id}` })
    if (!svg) continue
    templates.push(`<template data-pose="${escapeHtml(skill.id)}">${svg}</template>`)
  }
  return templates.join('')
}

function buildGoalHubs(ctx) {
  const map = {}
  for (const goal of ctx.site.goals ?? []) {
    const hub = (ctx.hubs ?? []).find((item) => item.goal === goal.skill)
    if (!hub) continue
    map[goal.key] = {
      href: ctx.path(hub.slug),
      label: `Ver a escada ${hubOfPhrase(hub)}`,
    }
  }
  return map
}

function renderNoJsFallback(ctx) {
  const hubs = ctx.hubs?.length ? ctx.hubs : [{ ...ctx.site.hub, pageKey: 'hub' }]
  const hubHref = ctx.path(hubs[0].slug)
  const homeHref = ctx.path()
  const items = QUIZ_QUESTIONS
    .map((q) => `<li><strong>${escapeHtml(q.shortLabel)}:</strong> ${escapeHtml(q.hint)}</li>`)
    .join('')

  const hubLinks = ctx.previa && hubs.length > 1
    ? hubs.map((hub, index) => `<a class="jf-btn${index === 0 ? '' : ' jf-btn--ghost'}" href="${escapeHtml(ctx.path(hub.slug))}">Ver escada ${escapeHtml(hubOfPhrase(hub))}</a>`).join('\n        ')
    : `<a class="jf-btn" href="${escapeHtml(hubHref)}">Ver escada da parada de mão</a>`

  return `
    <div class="jf-card jf-quiz-nojs" data-quiz-nojs>
      <h2 class="jf-h2 jf-quiz-nojs-title">Ative o JavaScript para fazer o teste</h2>
      <p class="jf-quiz-nojs-text">
        Este teste calcula seu degrau direto no seu navegador, sem enviar nenhuma resposta antes do cadastro.
        Sem JavaScript, o cálculo não consegue rodar neste aparelho.
      </p>
      <ul class="jf-quiz-nojs-list">${items}</ul>
      <div class="jf-quiz-nojs-actions">
        ${hubLinks}
        <a class="jf-btn jf-btn--ghost" href="${escapeHtml(homeHref)}">Explorar o mapa</a>
      </div>
    </div>
  `.trim()
}

function renderInteractiveShell(ctx) {
  return `
    <div class="jf-quiz-stage" data-quiz-stage hidden>
      <div class="jf-quiz-step-view" data-quiz-step-view>
        <div class="jf-quiz-progress-head">
          <button type="button" class="jf-quiz-back" data-quiz-back hidden>
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12.5 4.5 7 10l5.5 5.5"/>
            </svg>
            <span>Voltar</span>
          </button>
          <p class="jf-quiz-counter" data-quiz-counter>Pergunta 1 de 4</p>
        </div>
        <div class="jf-quiz-bar" role="progressbar" aria-label="Progresso do teste" aria-valuemin="1" aria-valuemax="4" aria-valuenow="1" data-quiz-bar>
          <span class="jf-quiz-bar-fill" data-quiz-bar-fill></span>
        </div>

        <form class="jf-card jf-quiz-panel" data-quiz-form novalidate>
          <div class="jf-quiz-slide" data-quiz-slide>
            <h2 class="jf-quiz-qtitle" id="jf-quiz-qtitle" tabindex="-1" data-quiz-qtitle></h2>
            <p class="jf-quiz-qhint" id="jf-quiz-qhint" data-quiz-qhint></p>

            <div class="jf-quiz-stepper" role="group" aria-labelledby="jf-quiz-qtitle">
              <button type="button" class="jf-quiz-stepbtn" data-quiz-dec aria-label="Diminuir">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
                  <path d="M5 12h14"/>
                </svg>
              </button>

              <div class="jf-quiz-value-wrap">
                <label class="jf-sr" for="jf-quiz-input" data-quiz-input-label>Quantidade</label>
                <input
                  id="jf-quiz-input"
                  class="jf-quiz-input"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  autocomplete="off"
                  enterkeyhint="next"
                  aria-describedby="jf-quiz-qhint jf-quiz-error"
                  data-quiz-input
                />
                <span class="jf-quiz-unit" data-quiz-unit aria-hidden="true"></span>
              </div>

              <button type="button" class="jf-quiz-stepbtn" data-quiz-inc aria-label="Aumentar">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14"/>
                </svg>
              </button>
            </div>

            <div class="jf-quiz-shortcuts" role="group" aria-label="Atalhos de faixa" data-quiz-shortcuts></div>
            <p class="jf-quiz-error" id="jf-quiz-error" role="alert" data-quiz-error hidden></p>
          </div>

          <div class="jf-quiz-actions">
            <button type="submit" class="jf-btn jf-quiz-next" data-quiz-next>
              <span data-quiz-next-label>Próxima pergunta</span>
              <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4.5 10h11M10.5 4.5 16 10l-5.5 5.5"/>
              </svg>
            </button>
          </div>
        </form>

        <p class="jf-quiz-privacy">Cálculo feito só neste aparelho. Nenhuma resposta sai daqui antes do cadastro.</p>
      </div>

      <div class="jf-quiz-result-view" data-quiz-result-view hidden>
        <p class="jf-sr" role="status" aria-live="polite" data-quiz-live></p>

        <section class="jf-quiz-goals-section" aria-labelledby="jf-quiz-goals-label">
          <p class="jf-quiz-goals-label" id="jf-quiz-goals-label">Escolha sua meta</p>
          <div class="jf-quiz-goals" role="group" aria-labelledby="jf-quiz-goals-label" data-quiz-goals></div>
        </section>

        <section class="jf-card jf-quiz-verdict" aria-labelledby="jf-quiz-verdict-heading" data-quiz-verdict>
          <div class="jf-quiz-verdict-top">
            <span class="jf-quiz-big-num" data-quiz-count>0</span>
            <div class="jf-quiz-verdict-copy">
              <h2 class="jf-quiz-verdict-heading" id="jf-quiz-verdict-heading" data-quiz-verdict-heading></h2>
              <p class="jf-quiz-verdict-note" data-quiz-verdict-note></p>
            </div>
          </div>

          <div class="jf-quiz-next-box" data-quiz-next-box>
            <div class="jf-quiz-next-pose" data-quiz-next-pose hidden></div>
            <div class="jf-quiz-next-info">
              <span class="jf-quiz-tag" data-quiz-next-tag>Próximo degrau</span>
              <p class="jf-quiz-next-name" data-quiz-next-name></p>
              <p class="jf-quiz-next-sub" data-quiz-next-sub hidden></p>
              <p class="jf-quiz-next-crit" data-quiz-next-crit></p>
              <a class="jf-quiz-inline-link" data-quiz-next-guide hidden>Ver guia deste degrau</a>
            </div>
          </div>

          <a class="jf-btn jf-quiz-cta" data-cta data-quiz-cta href="${escapeHtml(ctx.appSkillHref('flexao-inclinada'))}">
            Começar do meu degrau no Jota Fit
          </a>
          <p class="jf-quiz-cta-hint">Você cria a conta grátis e já abre direto nesse degrau.</p>${ctx.previa ? `
          <div class="jf-quiz-hub-wrap" data-quiz-hub-wrap hidden>
            <a class="jf-quiz-inline-link jf-quiz-hub-link" data-quiz-hub-link></a>
          </div>` : ''}
        </section>

        <section class="jf-quiz-block" aria-labelledby="jf-quiz-tracks-title">
          <div class="jf-quiz-block-head">
            <h2 class="jf-h2 jf-quiz-block-title" id="jf-quiz-tracks-title">Seu degrau em cada trilha</h2>
            <p class="jf-quiz-block-sub">Confira o critério de cada degrau. Se parecer pesado demais, desça um degrau com um toque.</p>
          </div>
          <div class="jf-quiz-tracks" data-quiz-tracks></div>
        </section>

        <section class="jf-quiz-block" aria-labelledby="jf-quiz-ladder-title">
          <div class="jf-quiz-block-head">
            <h2 class="jf-h2 jf-quiz-block-title" id="jf-quiz-ladder-title" data-quiz-ladder-title>Seu caminho</h2>
            <p class="jf-quiz-block-sub" data-quiz-ladder-sub></p>
          </div>
          <ol class="jf-quiz-ladder" data-quiz-ladder></ol>
        </section>

        <div class="jf-quiz-footer-actions">
          <button type="button" class="jf-btn jf-btn--ghost jf-quiz-restart-btn" data-quiz-restart>Refazer o teste</button>
          <p class="jf-quiz-privacy">Resultado educativo pelas suas respostas, calculado neste aparelho. Não substitui acompanhamento profissional.</p>
        </div>
      </div>
    </div>
  `.trim()
}

export function render(ctx) {
  const path = ctx.path('descubra-seu-degrau')
  const title = 'Descubra seu degrau na calistenia'
  const description = 'Responda 4 perguntas com número e descubra seu degrau em cada trilha e quantos passos faltam até a parada de mão, barra fixa, muscle up ou pistol.'
  const payload = buildQuizPayload(ctx)
  const templates = renderPoseTemplates(ctx, payload.skills)

  const goalHubsScript = ctx.previa
    ? `\n      <script type="application/json" data-quiz-hubs>${safeJsonScript(buildGoalHubs(ctx))}</script>`
    : ''

  const body = `
    <section class="jf-quiz" data-quiz>
      <div class="jf-quiz-head" data-quiz-head>
        <div class="jf-quiz-head-row">
          <h1 class="jf-h1 jf-quiz-title" tabindex="-1" data-quiz-page-title>Descubra seu degrau</h1>
          <button type="button" class="jf-quiz-restart-inline" data-quiz-restart data-quiz-restart-top hidden>Refazer</button>
        </div>
        <p class="jf-lead jf-quiz-lead">Quatro perguntas com número. Em 1 minuto você vê seu ponto de partida na calistenia.</p>
      </div>
      ${renderNoJsFallback(ctx)}
      ${renderInteractiveShell(ctx)}
      <div class="jf-quiz-templates" hidden aria-hidden="true">${templates}</div>
      <script type="application/json" data-quiz-data>${safeJsonScript(payload)}</script>${goalHubsScript}
    </section>
  `.trim()

  return [
    {
      path,
      pageKey: 'teste',
      title,
      description,
      body,
      scripts: ctx.previa ? ['track', 'quiz', 'quiz-previa'] : ['track', 'quiz'],
      breadcrumb: [
        { name: 'Calistenia', path: ctx.path() },
        { name: 'Descubra seu degrau', path },
      ],
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: title,
          description,
          url: ctx.absolute(path),
          inLanguage: 'pt-BR',
        },
      ],
    },
  ]
}
