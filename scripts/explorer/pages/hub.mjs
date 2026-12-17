// /calistenia/<hub.slug>/ (escada até a conquista). Dono: frente GERADOR.
import { escapeHtml } from '../html.mjs'
import {
  ARROW_SVG,
  CHEVRON_SVG,
  distinctCommunityName,
  formatGoalTarget,
  formatTarget,
  hubOfPhrase,
  renderPoseSlot,
} from '../layout.mjs'

function renderLadderItem(ctx, skill, index, { isFirst, isGoal, hub, showSupportTrack }) {
  const href = ctx.skillPath(skill.id)
  const comm = distinctCommunityName(skill)
  const stepNum = String(index + 1).padStart(2, '0')
  const state = isGoal ? 'conquistada' : isFirst ? 'em_progresso' : href ? 'disponivel' : 'bloqueada'
  const figure = renderPoseSlot(ctx, skill, { state, size: 72, idSuffix: `-hub-${skill.id}`, variant: 'step' })
  const equip = (skill.equipment ?? []).map((key) => ctx.equipmentLabel(key)).join(' · ')
  const supportTrack = showSupportTrack && !href && skill.track !== hub.track ? ctx.trackById.get(skill.track) : null

  const badge = isFirst
    ? '<span class="jf-gen-pill jf-gen-pill--gold">Comece aqui</span>'
    : isGoal
      ? '<span class="jf-gen-pill jf-gen-pill--solid">Conquista</span>'
      : !href
        ? '<span class="jf-gen-pill jf-gen-pill--muted">No app</span>'
        : ''

  const levelMeta = supportTrack
    ? `Degrau ${index + 1} · Nível ${escapeHtml(skill.tier)} · Apoio (${escapeHtml(supportTrack.name)})`
    : `Degrau ${index + 1} · Nível ${escapeHtml(skill.tier)}`

  const inner = `${figure}
    <div class="jf-gen-step-body">
      <div class="jf-gen-step-top">
        <span class="jf-gen-step-level">${levelMeta}</span>
        ${badge}
      </div>
      <h3 class="jf-gen-step-title">${escapeHtml(skill.name)}</h3>
      ${comm ? `<p class="jf-gen-skill-comm">${escapeHtml(comm)}</p>` : ''}
      <p class="jf-gen-step-criterion">${escapeHtml(skill.criterion)}</p>
      ${equip ? `<p class="jf-gen-step-equip">${escapeHtml(equip)}</p>` : ''}
    </div>
    ${href ? CHEVRON_SVG : ''}`

  const card = href
    ? `<a class="jf-card jf-gen-step-card jf-gen-step-card--link" href="${escapeHtml(href)}">${inner}</a>`
    : `<div class="jf-card jf-gen-step-card jf-gen-step-card--plain">${inner}</div>`

  const nodeClass = isGoal ? ' jf-gen-rail-node--goal' : isFirst ? ' jf-gen-rail-node--start' : href ? ' jf-gen-rail-node--open' : ''

  return `<li class="jf-gen-ladder-item" data-step-reveal${isFirst ? ' id="degrau-1"' : ''}>
    <div class="jf-gen-rail" aria-hidden="true">
      <span class="jf-gen-rail-node${nodeClass}">${stepNum}</span>
      <span class="jf-gen-rail-line"></span>
    </div>
    ${card}
  </li>`
}

function renderSupportCard(ctx, skill, idPrefix) {
  const href = ctx.skillPath(skill.id)
  const comm = distinctCommunityName(skill)
  const figure = renderPoseSlot(ctx, skill, { state: 'disponivel', size: 64, idSuffix: `-${idPrefix}-${skill.id}`, variant: 'thumb' })
  const equip = (skill.equipment ?? []).map((key) => ctx.equipmentLabel(key)).join(' · ')
  const inner = `${figure}
    <div class="jf-gen-skill-body">
      <div class="jf-gen-skill-head">
        <h4 class="jf-gen-skill-name">${escapeHtml(skill.name)}</h4>
        ${comm ? `<p class="jf-gen-skill-comm">${escapeHtml(comm)}</p>` : ''}
      </div>
      <p class="jf-gen-skill-criterion">${escapeHtml(skill.criterion)}</p>
      <div class="jf-gen-skill-meta">
        <span class="jf-gen-meta-level">Nível ${escapeHtml(skill.tier)}</span>
        ${equip ? `<span class="jf-gen-meta-dot" aria-hidden="true">·</span><span>${escapeHtml(equip)}</span>` : ''}
      </div>
    </div>
    ${href ? CHEVRON_SVG : ''}`

  return `<li class="jf-gen-support-item">
    ${href ? `<a class="jf-card jf-gen-skill-card" href="${escapeHtml(href)}">${inner}</a>` : `<div class="jf-card jf-gen-skill-card">${inner}</div>`}
  </li>`
}

function renderHub(ctx, hub) {
  const isDefaultHub = hub.pageKey === 'hub'
  const goal = ctx.skillsById.get(hub.goal)
  const goalComm = distinctCommunityName(goal)
  const ladderIds = [...ctx.prereqClosure(goal.id), goal.id]
  const ladderSet = new Set(ladderIds)
  const ladderSkills = ladderIds.map((id) => ctx.skillsById.get(id))

  const supportSkills = ctx.publishable
    .filter((skill) => skill.track === hub.track && !ladderSet.has(skill.id))
    .sort((a, b) => ctx.byLevel(a.id, b.id))

  const pikeSupport = supportSkills.filter((skill) => skill.id.includes('pike'))
  const inversionSupport = supportSkills.filter((skill) => !skill.id.includes('pike'))

  const linkedInLadder = ladderSkills.filter((skill) => ctx.skillPath(skill.id)).length
  const crossTrackCount = ladderSkills.filter((skill) => skill.track !== hub.track).length
  const track = ctx.trackById.get(hub.track)
  const firstTrail = ctx.site.trails?.find((item) => item.track === hub.track)
  const trailPath = firstTrail ? ctx.path(`trilha/${firstTrail.slug}`) : null
  const trackTotal = ctx.catalog.skills.filter((skill) => skill.track === hub.track).length
  const quizPath = ctx.path('descubra-seu-degrau')

  const heroPose = renderPoseSlot(ctx, goal, { state: 'conquistada', size: 220, idSuffix: '-hub-goal', variant: 'hero' })
  const ladderMarkup = ladderSkills
    .map((skill, index) => renderLadderItem(ctx, skill, index, {
      isFirst: index === 0,
      isGoal: skill.id === goal.id,
      hub,
      showSupportTrack: !isDefaultHub,
    }))
    .join('')

  const heroLead = isDefaultHub
    ? 'A escada completa do primeiro apoio inclinado até sustentar a parada livre, em ordem de nível.'
    : hub.goal === 'muscle-up'
      ? 'Do zero até o primeiro muscle up: puxada, transição e paralela na barra reta, em ordem de nível.'
      : `A escada completa do primeiro degrau até ${goal.name.toLowerCase()}, em ordem de nível.`

  const middleKpiLabel = supportSkills.length > 0 ? 'Degraus de apoio' : 'Guias públicos'
  const middleKpiValue = supportSkills.length > 0 ? supportSkills.length : linkedInLadder
  const goalTargetDisplay = isDefaultHub ? formatTarget(goal) : formatGoalTarget(goal)

  const ladderSub = isDefaultHub
    ? `${linkedInLadder} degraus já têm guia público completo. Os degraus de base aparecem na ordem da escada para você não pular etapa.`
    : `${linkedInLadder} degraus da trilha ${track?.name ?? ''} já têm guia público completo. Os outros ${crossTrackCount} são ramos de apoio de outras trilhas na ordem certa para você não pular etapa.`

  const supportSection = supportSkills.length
    ? `
<section class="jf-gen-section" aria-labelledby="apoio-titulo">
  <div class="jf-gen-section-head">
    <div>
      <h2 id="apoio-titulo" class="jf-h2">Ramos de apoio da escada</h2>
      <p class="jf-gen-section-sub">Não travam a sequência principal, mas aceleram força de ombro e confiança de cabeça para baixo.</p>
    </div>
  </div>

  <div class="jf-gen-branches">
    ${pikeSupport.length ? `<div class="jf-gen-branch">
      <h3 class="jf-gen-branch-title">Força de ombro (pikes)</h3>
      <p class="jf-gen-branch-desc">Constrói força para empurrar acima da cabeça e sustentar os ombros abertos na parada.</p>
      <ul class="jf-gen-support-list">
        ${pikeSupport.map((skill) => renderSupportCard(ctx, skill, 'pike')).join('')}
      </ul>
    </div>` : ''}

    ${inversionSupport.length ? `<div class="jf-gen-branch">
      <h3 class="jf-gen-branch-title">Primeira inversão</h3>
      <p class="jf-gen-branch-desc">Ajuda a controlar o corpo invertido com base firme antes de equilibrar só nas mãos.</p>
      <ul class="jf-gen-support-list">
        ${inversionSupport.map((skill) => renderSupportCard(ctx, skill, 'inv')).join('')}
      </ul>
    </div>` : ''}
  </div>
</section>

`
    : '\n'

  const closingCopy = isDefaultHub
    ? 'Salve suas tentativas, marque os degraus conquistados e acompanhe a progressão da parada de mão.'
    : `Salve suas tentativas, marque os degraus conquistados e acompanhe a progressão ${hubOfPhrase(hub)}.`

  const description = isDefaultHub
    ? `Os ${ladderSkills.length} degraus do zero até ${goal.name.toLowerCase()}, com critérios, figuras e ramos de apoio de força de ombro e primeira inversão.`
    : `Os ${ladderSkills.length} degraus do zero até ${goal.name.toLowerCase()}, com critérios, figuras de pose e ramos de apoio na ordem certa.`

  const body = `<section class="jf-gen-hub-hero jf-gen-enter">
  <div class="jf-gen-hub-hero-copy">
    <h1 class="jf-h1">${escapeHtml(hub.title)}</h1>
    ${goalComm ? `<p class="jf-gen-comm-name jf-gen-comm-name--hero">${escapeHtml(goalComm)}</p>` : ''}
    <p class="jf-lead">${escapeHtml(heroLead)}</p>

    <dl class="jf-gen-kpis">
      <div class="jf-gen-kpi">
        <dt>Degraus na escada</dt>
        <dd>${ladderSkills.length}</dd>
      </div>
      <div class="jf-gen-kpi">
        <dt>${escapeHtml(middleKpiLabel)}</dt>
        <dd>${middleKpiValue}</dd>
      </div>
      <div class="jf-gen-kpi">
        <dt>Meta final</dt>
        <dd>${escapeHtml(goalTargetDisplay)}</dd>
      </div>
    </dl>

    <div class="jf-gen-criterion jf-gen-criterion--compact">
      <span class="jf-gen-criterion-label">Critério da conquista</span>
      <p class="jf-gen-criterion-text">${escapeHtml(goal.criterion)}</p>
    </div>

    <div class="jf-gen-actions">
      <a class="jf-btn" href="#degrau-1">Ir para o 1º degrau ${ARROW_SVG}</a>
      <a class="jf-btn jf-btn--ghost" href="${escapeHtml(quizPath)}">Descubra seu degrau</a>
    </div>
  </div>

  <div class="jf-gen-hub-hero-stage">
    ${heroPose}
  </div>
</section>

<section class="jf-gen-section" aria-labelledby="escada-titulo">
  <div class="jf-gen-section-head">
    <div>
      <h2 id="escada-titulo" class="jf-h2">Escada em ${ladderSkills.length} degraus</h2>
      <p class="jf-gen-section-sub">${escapeHtml(ladderSub)}</p>
    </div>
  </div>

  <ol class="jf-gen-ladder">
    ${ladderMarkup}
  </ol>
</section>
${supportSection}<section class="jf-gen-section" aria-labelledby="hub-cta-titulo">
  <div class="jf-card jf-gen-closing">
    <div class="jf-gen-closing-copy">
      <h2 id="hub-cta-titulo" class="jf-h2">Registre cada degrau no Jota Fit</h2>
      <p class="jf-lead">${escapeHtml(closingCopy)}</p>
    </div>
    <div class="jf-gen-actions">
      <a class="jf-btn" data-cta href="${escapeHtml(ctx.appSkillHref(goal.id))}">Começar essa progressão no Jota Fit ${ARROW_SVG}</a>
      ${trailPath ? `<a class="jf-btn jf-btn--ghost" href="${escapeHtml(trailPath)}">Ver os ${trackTotal} degraus da trilha</a>` : ''}
    </div>
  </div>
</section>`

  const hubPath = ctx.path(hub.slug)
  return {
    path: hubPath,
    pageKey: hub.pageKey,
    title: `${hub.title}: escada em ${ladderSkills.length} degraus | Jota Fit`,
    description,
    ogType: 'article',
    breadcrumb: [
      { name: 'Início', path: ctx.path() },
      { name: hub.title, path: hubPath },
    ],
    body,
    scripts: ['track'],
  }
}

export function render(ctx) {
  const hubs = ctx.hubs?.length ? ctx.hubs : [{ ...ctx.site.hub, pageKey: 'hub' }]
  return hubs.map((hub) => renderHub(ctx, hub))
}
