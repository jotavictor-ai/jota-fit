// /calistenia/ (início do mapa). Dono: frente GERADOR.
import { escapeHtml } from '../html.mjs'
import { ARROW_SVG, distinctCommunityName, formatGoalTarget, formatTarget, renderPoseSlot, renderSkillCard } from '../layout.mjs'
import { renderBodyMap, renderEquipmentFilter } from '../sections/bodymap.mjs'

function renderHeroMilestones(ctx, goal) {
  const closure = [...ctx.prereqClosure(goal.id), goal.id]
  const picks = [closure[0], 'chute-parada', 'parada-parede-barriga', goal.id]
    .map((id) => ctx.skillsById.get(id))
    .filter(Boolean)

  const svg = ctx.poseSvg(goal.id, { state: 'conquistada', size: 220, idSuffix: '-home-hero' })
  if (svg) {
    return `<div class="jf-gen-conquest-stage jf-gen-conquest-stage--svg" data-pose-slot="${escapeHtml(goal.id)}">
      ${svg}
      <p class="jf-gen-stage-caption">${escapeHtml(goal.name)} · ${escapeHtml(formatTarget(goal))}</p>
    </div>`
  }

  const rows = picks.map((item, index) => {
    const isGoal = item.id === goal.id
    return `<li class="jf-gen-preview-step${isGoal ? ' jf-gen-preview-step--goal' : ''}">
      <span class="jf-gen-preview-dot" aria-hidden="true">${index === 0 ? '1' : isGoal ? '★' : `N${escapeHtml(item.tier)}`}</span>
      <span class="jf-gen-preview-name">${escapeHtml(item.name)}</span>
      <span class="jf-gen-preview-target">${escapeHtml(formatTarget(item))}</span>
    </li>`
  }).join('')

  return `<div class="jf-gen-conquest-stage jf-gen-conquest-stage--ladder" data-pose-slot="${escapeHtml(goal.id)}">
    <p class="jf-gen-stage-label">Caminho até o topo</p>
    <ol class="jf-gen-preview-list">${rows}</ol>
  </div>`
}

function renderMultiConquestCard(ctx, hub) {
  const goal = ctx.skillsById.get(hub.goal)
  const goalComm = distinctCommunityName(goal)
  const ladderIds = [...ctx.prereqClosure(goal.id), goal.id]
  const minTier = Math.min(...ladderIds.map((id) => ctx.skillsById.get(id).tier))
  const hubPath = ctx.path(hub.slug)
  const track = ctx.trackById.get(hub.track)
  const trail = ctx.site.trails?.find((item) => item.track === hub.track)
  const trailPath = trail ? ctx.path(`trilha/${trail.slug}`) : null
  const trailCount = ctx.catalog.skills.filter((s) => s.track === hub.track).length
  const svg = ctx.poseSvg(goal.id, { state: 'conquistada', size: 120, idSuffix: `-home-${hub.slug}` })

  return `<article class="jf-card jf-gen-conquest jf-gen-conquest--multi" data-conquest-card="${escapeHtml(hub.slug)}">
      <div class="jf-gen-conquest-top">
        <div class="jf-gen-conquest-head">
          <span class="jf-gen-pill jf-gen-pill--gold">${escapeHtml(track?.name ?? 'Conquista')}</span>
          <h3 class="jf-gen-conquest-title">${escapeHtml(hub.title)}</h3>
          ${goalComm ? `<p class="jf-gen-comm-name">${escapeHtml(goalComm)}</p>` : ''}
        </div>
        ${svg ? `<div class="jf-gen-conquest-pose" data-pose-slot="${escapeHtml(goal.id)}">${svg}</div>` : ''}
      </div>

      <dl class="jf-gen-kpis">
        <div class="jf-gen-kpi">
          <dt>Degraus</dt>
          <dd>${ladderIds.length}</dd>
        </div>
        <div class="jf-gen-kpi">
          <dt>Nível</dt>
          <dd>${minTier} a ${goal.tier}</dd>
        </div>
        <div class="jf-gen-kpi">
          <dt>Meta final</dt>
          <dd>${escapeHtml(formatGoalTarget(goal))}</dd>
        </div>
      </dl>

      <p class="jf-gen-conquest-criterion">${escapeHtml(goal.criterion)}</p>

      <div class="jf-gen-conquest-foot">
        <a class="jf-btn" href="${escapeHtml(hubPath)}">Ver a escada completa ${ARROW_SVG}</a>
        ${trailPath && track ? `<a class="jf-gen-text-link jf-gen-conquest-trail-link" href="${escapeHtml(trailPath)}">Trilha ${escapeHtml(track.name)} (${trailCount})</a>` : ''}
      </div>
    </article>`
}

export function render(ctx) {
  const hubs = ctx.hubs?.length ? ctx.hubs : [{ ...ctx.site.hub, pageKey: 'hub' }]
  const multiHub = hubs.length > 1
  const goal = ctx.skillsById.get(hubs[0].goal)
  const goalComm = distinctCommunityName(goal)
  const ladderIds = [...ctx.prereqClosure(goal.id), goal.id]
  const publishableSorted = [...ctx.publishable].sort((a, b) => ctx.byLevel(a.id, b.id))

  const hubPath = ctx.path(hubs[0].slug)
  const quizPath = ctx.path('descubra-seu-degrau')
  const firstTrail = ctx.site.trails?.[0]
  const trailPath = firstTrail ? ctx.path(`trilha/${firstTrail.slug}`) : null
  const trailTrack = firstTrail ? ctx.trackById.get(firstTrail.track) : null
  const trailCount = firstTrail ? ctx.catalog.skills.filter((s) => s.track === firstTrail.track).length : 0
  const muscles = ctx.site.muscles ?? []
  const firstMuscle = muscles[0]
  const musclePath = firstMuscle ? ctx.path(`musculo/${firstMuscle.slug}`) : null

  const minTier = Math.min(...ladderIds.map((id) => ctx.skillsById.get(id).tier))
  const cards = publishableSorted.map((skill) => renderSkillCard(ctx, skill, { idPrefix: 'home' })).join('')
  const heroVisual = multiHub ? '' : renderHeroMilestones(ctx, goal)

  const conquestSection = multiHub
    ? `<div class="jf-gen-conquest-wrap" aria-labelledby="conquista-titulo">
    <div class="jf-gen-section-head">
      <h2 id="conquista-titulo" class="jf-h2">O que você quer conquistar</h2>
    </div>

    <div class="jf-gen-conquests-grid">
      ${hubs.map((hub) => renderMultiConquestCard(ctx, hub)).join('\n      ')}
    </div>
  </div>`
    : `<div class="jf-gen-conquest-wrap" aria-labelledby="conquista-titulo">
    <div class="jf-gen-section-head">
      <h2 id="conquista-titulo" class="jf-h2">O que você quer conquistar</h2>
      ${trailPath && trailTrack ? `<a class="jf-gen-text-link" href="${escapeHtml(trailPath)}">Trilha ${escapeHtml(trailTrack.name)} (${trailCount} degraus)</a>` : ''}
    </div>

    <article class="jf-card jf-gen-conquest">
      <div class="jf-gen-conquest-main">
        <div class="jf-gen-conquest-head">
          <span class="jf-gen-pill jf-gen-pill--gold">Conquista em destaque</span>
          <h3 class="jf-gen-conquest-title">${escapeHtml(hubs[0].title)}</h3>
          ${goalComm ? `<p class="jf-gen-comm-name">${escapeHtml(goalComm)}</p>` : ''}
        </div>

        <dl class="jf-gen-kpis">
          <div class="jf-gen-kpi">
            <dt>Degraus</dt>
            <dd>${ladderIds.length}</dd>
          </div>
          <div class="jf-gen-kpi">
            <dt>Nível</dt>
            <dd>${minTier} a ${goal.tier}</dd>
          </div>
          <div class="jf-gen-kpi">
            <dt>Meta final</dt>
            <dd>${escapeHtml(formatTarget(goal))}</dd>
          </div>
        </dl>

        <p class="jf-gen-conquest-criterion">${escapeHtml(goal.criterion)}</p>

        <div class="jf-gen-actions">
          <a class="jf-btn" href="${escapeHtml(hubPath)}">Ver a escada completa ${ARROW_SVG}</a>
        </div>
      </div>

      ${heroVisual}
    </article>
  </div>`

  const muscleLinksHtml = muscles.length > 1
    ? `<div class="jf-gen-head-links">${muscles.map((item) => `<a class="jf-gen-text-link" href="${escapeHtml(ctx.path(`musculo/${item.slug}`))}">Ver página de ${escapeHtml(item.label)}</a>`).join('')}</div>`
    : musclePath && firstMuscle
      ? `<a class="jf-gen-text-link" href="${escapeHtml(musclePath)}">Ver página de ${escapeHtml(firstMuscle.label)}</a>`
      : ''

  const body = `<section class="jf-gen-hero jf-gen-enter">
  <div class="jf-gen-hero-copy">
    <h1 class="jf-h1">O mapa da calistenia</h1>
    <p class="jf-lead">${escapeHtml(ctx.site.tagline)}</p>
  </div>

  ${conquestSection}
</section>

<section class="jf-gen-section" aria-labelledby="teste-entrada-titulo">
  <div class="jf-card jf-gen-quiz-strip">
    <div class="jf-gen-quiz-copy">
      <span class="jf-gen-pill">4 perguntas · 1 minuto</span>
      <h2 id="teste-entrada-titulo" class="jf-h2">Descubra em que degrau você está</h2>
      <p class="jf-lead">Informe quantas flexões, barras, prancha e agachamentos você faz hoje e veja onde começar em cada trilha.</p>
    </div>
    <div class="jf-gen-quiz-action">
      <a class="jf-btn jf-btn--ghost" href="${escapeHtml(quizPath)}">Fazer o teste de 1 minuto ${ARROW_SVG}</a>
    </div>
  </div>
</section>

<section class="jf-gen-section jf-gen-explore" data-filter-scope aria-labelledby="explorar-titulo">
  <div class="jf-gen-section-head">
    <div>
      <h2 id="explorar-titulo" class="jf-h2">Explore por músculo ou equipamento</h2>
      <p class="jf-gen-section-sub">Filtre as ${publishableSorted.length} progressões públicas pelo músculo trabalhado ou pelo que você tem para treinar.</p>
    </div>
    ${muscleLinksHtml}
  </div>

  <div class="jf-gen-filter-shell">
    ${renderEquipmentFilter(ctx, { skills: publishableSorted })}
    ${renderBodyMap(ctx, { skills: publishableSorted })}
  </div>

  <ul class="jf-gen-skill-grid">
    ${cards}
  </ul>

  <p class="jf-gen-empty" data-filter-empty hidden>Nenhuma skill combina esse músculo com esse equipamento. Limpe um filtro para ver todas as ${publishableSorted.length} progressões.</p>
</section>`

  return [{
    path: ctx.path(),
    pageKey: 'inicio',
    // Nome público decidido (PRD, padrão aceito pelo João em 16/12/2026): vem do site.yaml.
    title: ctx.site.name,
    description: ctx.site.tagline,
    ogType: 'website',
    jsonLd: [{
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: ctx.site.name,
      url: ctx.absolute(ctx.path()),
      inLanguage: 'pt-BR',
      description: ctx.site.tagline,
    }],
    breadcrumb: [{ name: 'Início', path: ctx.path() }],
    body,
    scripts: ['track', 'map'],
  }]
}

// Re-exporta helper se algum consumidor inspecionar o estágio de pose da home.
export { renderPoseSlot }
