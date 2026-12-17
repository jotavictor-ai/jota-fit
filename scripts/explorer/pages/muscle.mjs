// /calistenia/musculo/<slug>/. Dono: frente GERADOR.
import { escapeHtml } from '../html.mjs'
import { ARROW_SVG, hubOfPhrase, renderSkillCard } from '../layout.mjs'
import { renderBodyMap, renderEquipmentFilter } from '../sections/bodymap.mjs'

function joinPt(items) {
  if (items.length <= 1) return items[0] ?? ''
  if (items.length === 2) return `${items[0]} e ${items[1]}`
  return `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`
}

export function render(ctx) {
  return (ctx.site.muscles ?? []).map((muscle) => {
    const hub = ctx.hubForMuscle ? ctx.hubForMuscle(muscle) : ctx.site.hub
    const hubPath = ctx.path(hub.slug)
    const pagePath = ctx.path(`musculo/${muscle.slug}`)
    const skills = ctx.publishable
      .filter((skill) => [...skill.muscles.primary, ...skill.muscles.secondary].some((key) => muscle.regions.includes(key)))
      .sort((a, b) => ctx.byLevel(a.id, b.id))

    const regionLabels = joinPt(muscle.regions.map((key) => ctx.muscleLabel(key)))
    const cards = skills.map((skill) => renderSkillCard(ctx, skill, { idPrefix: `muscle-${muscle.slug}` })).join('')

    const body = `<section class="jf-gen-page-hero jf-gen-enter">
  <h1 class="jf-h1">${escapeHtml(muscle.label)}</h1>
  <p class="jf-lead">${skills.length} progressões públicas de calistenia que trabalham ${escapeHtml(regionLabels.toLowerCase())}.</p>

  <div class="jf-gen-actions">
    <a class="jf-btn" href="${escapeHtml(hubPath)}">Ver escada ${escapeHtml(hubOfPhrase(hub))} ${ARROW_SVG}</a>
  </div>
</section>

<section class="jf-gen-section jf-gen-explore" data-filter-scope aria-labelledby="musculo-lista-titulo">
  <div class="jf-gen-section-head">
    <h2 id="musculo-lista-titulo" class="jf-h2">Mapa e progressões para ${escapeHtml(muscle.label.toLowerCase())}</h2>
  </div>

  <div class="jf-gen-filter-shell">
    ${renderEquipmentFilter(ctx, { skills })}
    ${renderBodyMap(ctx, { skills, selected: muscle.regions })}
  </div>

  <ul class="jf-gen-skill-grid">
    ${cards}
  </ul>

  <p class="jf-gen-empty" data-filter-empty hidden>Nenhuma skill encontrada para essa combinação. Limpe um filtro para ver todas as ${skills.length} progressões.</p>
</section>`

    return {
      path: pagePath,
      pageKey: `musculo-${muscle.slug}`,
      title: `Calistenia para ${muscle.label.toLowerCase()}: ${skills.length} progressões | Jota Fit`,
      description: `${skills.length} skills de calistenia que trabalham ${regionLabels.toLowerCase()}, organizadas por nível e equipamento.`,
      ogType: 'article',
      breadcrumb: [
        { name: 'Início', path: ctx.path() },
        { name: muscle.label, path: pagePath },
      ],
      body,
      scripts: ['track', 'map'],
    }
  })
}
