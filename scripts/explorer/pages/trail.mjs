// /calistenia/trilha/<slug>/. Dono: frente GERADOR.
import { escapeHtml } from '../html.mjs'
import { ARROW_SVG, CHEVRON_SVG, distinctCommunityName, hubOfPhrase, renderPoseSlot } from '../layout.mjs'

export function render(ctx) {
  const quizPath = ctx.path('descubra-seu-degrau')

  return (ctx.site.trails ?? []).map((trail) => {
    const hub = ctx.hubForTrack ? ctx.hubForTrack(trail.track) : (trail.track === ctx.site.hub.track ? ctx.site.hub : null)
    const hubPath = hub ? ctx.path(hub.slug) : null
    const track = ctx.trackById.get(trail.track)
    const pagePath = ctx.path(`trilha/${trail.slug}`)
    const skills = ctx.catalog.skills
      .filter((skill) => skill.track === trail.track)
      .sort((a, b) => ctx.byLevel(a.id, b.id))

    const pubCount = skills.filter((skill) => Boolean(ctx.skillPath(skill.id))).length
    const tiers = [...new Set(skills.map((skill) => skill.tier))].sort((a, b) => a - b)

    const groupsHtml = tiers.map((tier) => {
      const items = skills.filter((skill) => skill.tier === tier)
      const rows = items.map((skill) => {
        const href = ctx.skillPath(skill.id)
        const comm = distinctCommunityName(skill)
        const figure = renderPoseSlot(ctx, skill, {
          state: href ? 'disponivel' : 'bloqueada',
          size: 56,
          idSuffix: `-trail-${skill.id}`,
          variant: 'thumb',
        })
        const content = `${figure}
          <div class="jf-gen-skill-body">
            <div class="jf-gen-skill-head">
              <h3 class="jf-gen-skill-name">${escapeHtml(skill.name)}</h3>
              ${comm ? `<p class="jf-gen-skill-comm">${escapeHtml(comm)}</p>` : ''}
            </div>
            <p class="jf-gen-skill-criterion">${escapeHtml(skill.criterion)}</p>
          </div>
          ${href ? CHEVRON_SVG : '<span class="jf-gen-pill jf-gen-pill--muted">No app</span>'}`

        return `<li class="jf-gen-trail-item">
          ${href
            ? `<a class="jf-card jf-gen-skill-card" href="${escapeHtml(href)}">${content}</a>`
            : `<div class="jf-card jf-gen-skill-card jf-gen-skill-card--plain">${content}</div>`}
        </li>`
      }).join('')

      return `<section class="jf-gen-tier-group" aria-labelledby="nivel-${tier}">
        <div class="jf-gen-tier-head">
          <h2 id="nivel-${tier}" class="jf-gen-tier-title">Nível ${tier}</h2>
          <span class="jf-gen-tier-count">${items.length} ${items.length === 1 ? 'degrau' : 'degraus'}</span>
        </div>
        <ol class="jf-gen-trail-list">${rows}</ol>
      </section>`
    }).join('')

    const firstName = skills[0]?.name ?? ''
    const lastName = skills.at(-1)?.name ?? ''

    const body = `<section class="jf-gen-page-hero jf-gen-enter">
  <h1 class="jf-h1">${escapeHtml(track.name)}</h1>
  <p class="jf-lead">${escapeHtml(track.description)}</p>

  <dl class="jf-gen-kpis">
    <div class="jf-gen-kpi">
      <dt>Degraus na trilha</dt>
      <dd>${skills.length}</dd>
    </div>
    <div class="jf-gen-kpi">
      <dt>Guias públicos</dt>
      <dd>${pubCount}</dd>
    </div>
    <div class="jf-gen-kpi">
      <dt>Níveis</dt>
      <dd>${tiers[0]} a ${tiers.at(-1)}</dd>
    </div>
  </dl>

  <div class="jf-gen-actions">
    ${hub && hubPath ? `<a class="jf-btn" href="${escapeHtml(hubPath)}">Ver escada ${escapeHtml(hubOfPhrase(hub))} ${ARROW_SVG}</a>` : ''}
    <a class="jf-btn jf-btn--ghost" href="${escapeHtml(quizPath)}">Descubra seu degrau</a>
  </div>
</section>

<div class="jf-gen-section jf-gen-trail-groups">
  ${groupsHtml}
</div>`

    return {
      path: pagePath,
      pageKey: `trilha-${trail.slug}`,
      title: `Trilha ${track.name}: ${skills.length} degraus | Jota Fit`,
      description: `Todos os ${skills.length} degraus da trilha ${track.name} na calistenia, de ${firstName.toLowerCase()} até ${lastName.toLowerCase()}.`,
      ogType: 'article',
      breadcrumb: [
        { name: 'Início', path: ctx.path() },
        { name: track.name, path: pagePath },
      ],
      body,
      scripts: ['track'],
    }
  })
}
