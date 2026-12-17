// /calistenia/skill/<slug>/ (uma página por skill publicável). Dono: frente GERADOR.
import { escapeHtml } from '../html.mjs'
import { ARROW_SVG, CHEVRON_SVG, distinctCommunityName, renderPoseSlot } from '../layout.mjs'
import { videoJsonLd } from '../seo.mjs'

function splitJoaoNote(text) {
  if (!text) return null
  const match = text.match(/Cada corpo tem seu tempo[.!]?\s*$/i)
  const note = match ? match[0].trim() : ''
  const story = match ? text.slice(0, match.index).trim() : text.trim()
  return { story, note }
}

function renderNeighborList(ctx, items, emptyLabel) {
  if (!items.length) return `<p class="jf-gen-neighbor-empty">${escapeHtml(emptyLabel)}</p>`
  const rows = items.map((item) => {
    const href = ctx.skillPath(item.id)
    if (href) {
      return `<li>
        <a class="jf-gen-neighbor-link" href="${escapeHtml(href)}">
          <span>
            <strong>${escapeHtml(item.name)}</strong>
            <small>Nível ${escapeHtml(item.tier)}</small>
          </span>
          ${CHEVRON_SVG}
        </a>
      </li>`
    }
    return `<li class="jf-gen-neighbor-plain">
      <span>
        <strong>${escapeHtml(item.name)}</strong>
        <small>Nível ${escapeHtml(item.tier)} · No app</small>
      </span>
    </li>`
  }).join('')
  return `<ul class="jf-gen-neighbor-list">${rows}</ul>`
}

function findMusclePage(muscles, primaryMuscles, secondaryMuscles) {
  const list = muscles ?? []
  return (
    list.find((item) => primaryMuscles.some((key) => item.regions.includes(key))) ??
    list.find((item) => secondaryMuscles.some((key) => item.regions.includes(key))) ??
    null
  )
}

export function render(ctx) {
  return ctx.publishable.map((skill) => {
    const hub = ctx.hubForSkill ? ctx.hubForSkill(skill.id) : ctx.site.hub
    const hubPath = ctx.path(hub.slug)
    const slug = ctx.site.slugs[skill.id]
    const pagePath = ctx.skillPath(skill.id)
    const comm = distinctCommunityName(skill)
    const track = ctx.trackById.get(skill.track)
    const trailEntry = ctx.site.trails?.find((item) => item.track === skill.track)
    const trailPath = trailEntry ? ctx.path(`trilha/${trailEntry.slug}`) : null

    const hasLoop = Boolean(skill.media?.loop)
    const loopSrc = hasLoop ? `/${skill.media.loop}` : null
    const posterSrc = skill.media?.poster ? `/${skill.media.poster}` : null
    const videoDesc = `Demonstração em loop de ${skill.name}: ${skill.cues?.[0] ?? skill.criterion}`

    const poseStage = renderPoseSlot(ctx, skill, {
      state: skill.id === hub.goal ? 'conquistada' : 'disponivel',
      size: 280,
      idSuffix: '-main',
      variant: 'hero',
    })

    const cuesHtml = (skill.cues ?? []).map((cue, index) => `<li class="jf-gen-cue-item">
      <span class="jf-gen-cue-num" aria-hidden="true">${index + 1}</span>
      <span>${escapeHtml(cue)}</span>
    </li>`).join('')

    const errorsHtml = (skill.commonErrors ?? []).map((err) => `<li class="jf-gen-error-item">
      <span class="jf-gen-error-mark" aria-hidden="true">!</span>
      <span>${escapeHtml(err)}</span>
    </li>`).join('')

    const primaryMuscles = skill.muscles?.primary ?? []
    const secondaryMuscles = skill.muscles?.secondary ?? []
    const musclePage = findMusclePage(ctx.site.muscles, primaryMuscles, secondaryMuscles)
    const musclePath = musclePage ? ctx.path(`musculo/${musclePage.slug}`) : null
    const equipLabels = (skill.equipment ?? []).map((key) => ctx.equipmentLabel(key))

    const prevSkills = (skill.prereqs ?? [])
      .map((id) => ctx.skillsById.get(id))
      .filter(Boolean)
      .sort((a, b) => ctx.byLevel(a.id, b.id))

    const nextSkills = ctx.catalog.skills
      .filter((candidate) => (candidate.prereqs ?? []).includes(skill.id))
      .sort((a, b) => ctx.byLevel(a.id, b.id))

    const joao = splitJoaoNote(skill.joaoRef)

    const loopSection = hasLoop
      ? `<section class="jf-gen-section jf-gen-loop-section" aria-labelledby="loop-titulo">
  <h2 id="loop-titulo" class="jf-h2">Demonstração em vídeo</h2>
  <figure class="jf-card jf-gen-loop-figure">
    <div class="jf-gen-loop-frame">
      <video class="jf-gen-loop-video" data-loop-src="${escapeHtml(loopSrc)}"${posterSrc ? ` poster="${escapeHtml(posterSrc)}"` : ''} muted playsinline loop preload="none" tabindex="0" width="720" height="540" aria-label="${escapeHtml(videoDesc)}"></video>
    </div>
    <figcaption class="jf-gen-loop-caption">${escapeHtml(videoDesc)}<noscript> <a class="jf-gen-inline-link" href="${escapeHtml(loopSrc)}">Abrir vídeo</a>.</noscript></figcaption>
  </figure>
</section>`
      : ''

    const joaoSection = joao
      ? `<section class="jf-gen-section" aria-labelledby="joao-relato-titulo">
  <div class="jf-card jf-gen-joao-card">
    <h2 id="joao-relato-titulo" class="jf-gen-joao-title">Na experiência do João</h2>
    ${joao.story ? `<p class="jf-gen-joao-story">${escapeHtml(joao.story)}</p>` : ''}
    ${joao.note ? `<p class="jf-gen-joao-note">${escapeHtml(joao.note)}</p>` : ''}
  </div>
</section>`
      : ''

    const equipGroup = equipLabels.length
      ? `
      <div class="jf-gen-spec-group">
        <h3>Equipamento</h3>
        <ul class="jf-gen-tag-list">
          ${equipLabels.map((label) => `<li class="jf-gen-pill">${escapeHtml(label)}</li>`).join('')}
        </ul>
      </div>`
      : ''

    const specsHeading = equipLabels.length ? 'Músculos e equipamento' : 'Músculos trabalhados'

    const body = `<section class="jf-gen-skill-hero">
  <div class="jf-gen-skill-hero-head jf-gen-enter">
    <div class="jf-gen-skill-tags">
      ${trailPath && track ? `<a class="jf-gen-pill jf-gen-pill--link" href="${escapeHtml(trailPath)}">${escapeHtml(track.name)}</a>` : track ? `<span class="jf-gen-pill">${escapeHtml(track.name)}</span>` : ''}
      <span class="jf-gen-pill jf-gen-pill--gold">Nível ${escapeHtml(skill.tier)}</span>
      ${equipLabels.map((label) => `<span class="jf-gen-pill">${escapeHtml(label)}</span>`).join('')}
    </div>

    <h1 class="jf-h1">${escapeHtml(skill.name)}</h1>
    ${comm ? `<p class="jf-gen-comm-name jf-gen-comm-name--hero">${escapeHtml(comm)}</p>` : ''}
  </div>

  <div class="jf-gen-skill-hero-stage jf-gen-enter">
    ${poseStage}
  </div>

  <div class="jf-gen-skill-hero-action">
    <div class="jf-gen-criterion" aria-label="Critério para conquistar">
      <span class="jf-gen-criterion-label">Critério de conquistado</span>
      <p class="jf-gen-criterion-text">${escapeHtml(skill.criterion)}</p>
    </div>

    <div class="jf-gen-cta-bar">
      <a class="jf-btn jf-gen-cta-btn" data-cta href="${escapeHtml(ctx.appSkillHref(skill.id))}">Começar essa progressão no Jota Fit ${ARROW_SVG}</a>
    </div>
  </div>
</section>

<section class="jf-gen-section jf-gen-guide-grid" aria-label="Execução e cuidados">
  <div class="jf-card jf-gen-panel">
    <h2 class="jf-h2">Como fazer</h2>
    <ol class="jf-gen-cue-list">
      ${cuesHtml}
    </ol>
  </div>

  <div class="jf-card jf-gen-panel">
    <h2 class="jf-h2">Erros comuns</h2>
    <ul class="jf-gen-error-list">
      ${errorsHtml}
    </ul>
  </div>
</section>

${loopSection}

${joaoSection}

<section class="jf-gen-section" aria-labelledby="musculos-equip-titulo">
  <div class="jf-card jf-gen-specs">
    <div class="jf-gen-specs-head">
      <h2 id="musculos-equip-titulo" class="jf-h2">${specsHeading}</h2>
      ${musclePage && musclePath ? `<a class="jf-gen-text-link" href="${escapeHtml(musclePath)}">Ver mais skills de ${escapeHtml(musclePage.label)}</a>` : ''}
    </div>

    <div class="jf-gen-spec-groups${equipLabels.length ? '' : ' jf-gen-spec-groups--two'}">
      <div class="jf-gen-spec-group">
        <h3>Principais</h3>
        <ul class="jf-gen-tag-list">
          ${primaryMuscles.map((key) => `<li class="jf-gen-pill jf-gen-pill--gold">${escapeHtml(ctx.muscleLabel(key))}</li>`).join('')}
        </ul>
      </div>

      ${secondaryMuscles.length ? `<div class="jf-gen-spec-group">
        <h3>Secundários</h3>
        <ul class="jf-gen-tag-list">
          ${secondaryMuscles.map((key) => `<li class="jf-gen-pill">${escapeHtml(ctx.muscleLabel(key))}</li>`).join('')}
        </ul>
      </div>` : ''}
${equipGroup}
    </div>
  </div>
</section>

<section class="jf-gen-section" aria-labelledby="degraus-vizinhos-titulo">
  <div class="jf-gen-section-head">
    <h2 id="degraus-vizinhos-titulo" class="jf-h2">Na escada de progressão</h2>
    <a class="jf-gen-text-link" href="${escapeHtml(hubPath)}">Voltar para ${escapeHtml(hub.title)}</a>
  </div>

  <div class="jf-gen-neighbors">
    <div class="jf-card jf-gen-neighbor-box">
      <h3 class="jf-gen-neighbor-heading">Degrau anterior</h3>
      ${renderNeighborList(ctx, prevSkills, 'Primeiro degrau desta progressão.')}
    </div>
    <div class="jf-card jf-gen-neighbor-box">
      <h3 class="jf-gen-neighbor-heading">Próximo degrau</h3>
      ${renderNeighborList(ctx, nextSkills, 'Último degrau publicado nesta sequência.')}
    </div>
  </div>
</section>`

    const title = `${skill.name}: como conquistar na calistenia | Jota Fit`
    const descParts = [
      comm ? `${skill.name} (${comm})` : skill.name,
      `nível ${skill.tier}.`,
      `Critério: ${skill.criterion}.`,
      'Dicas, erros comuns e progressão na calistenia.',
    ]

    return {
      path: pagePath,
      pageKey: `skill-${slug}`,
      title,
      description: descParts.join(' '),
      ogType: 'article',
      ogImage: posterSrc ?? undefined,
      stickyCta: true,
      breadcrumb: [
        { name: 'Início', path: ctx.path() },
        { name: hub.title, path: hubPath },
        { name: skill.name, path: pagePath },
      ],
      jsonLd: hasLoop ? [videoJsonLd(ctx, skill, videoDesc)] : [],
      body,
      scripts: ['track'],
    }
  })
}
