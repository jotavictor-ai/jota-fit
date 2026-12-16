// /calistenia/ (início do mapa). Dono: frente do gerador. FUNDAÇÃO: stub.
import { escapeHtml } from '../html.mjs'
import { renderBodyMap, renderEquipmentFilter } from '../sections/bodymap.mjs'

export function render(ctx) {
  const cards = ctx.publishable.map((skill) => `<li><a href="${ctx.skillPath(skill.id)}">${escapeHtml(skill.name)}</a></li>`).join('')
  return [{
    path: ctx.path(), pageKey: 'inicio', title: ctx.site.name, description: ctx.site.tagline,
    body: `<main><h1>${escapeHtml(ctx.site.name)}</h1><p>${escapeHtml(ctx.site.tagline)}</p><a href="${ctx.path(ctx.site.hub.slug)}">${escapeHtml(ctx.site.hub.title)}</a> <a href="${ctx.path('descubra-seu-degrau')}">Descubra seu degrau</a>${renderEquipmentFilter(ctx, { skills: ctx.publishable })}${renderBodyMap(ctx, { skills: ctx.publishable })}<ul>${cards}</ul></main>`,
    scripts: ['track', 'map'],
  }]
}
