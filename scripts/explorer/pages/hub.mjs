// /calistenia/<hub.slug>/ (escada até a conquista). Dono: frente do gerador. FUNDAÇÃO: stub.
import { escapeHtml } from '../html.mjs'

export function render(ctx) {
  const ids = [...ctx.prereqClosure(ctx.site.hub.goal), ctx.site.hub.goal]
  const steps = ids.map((id) => {
    const skill = ctx.skillsById.get(id)
    const href = ctx.skillPath(id)
    return `<li>${href ? `<a href="${href}">${escapeHtml(skill.name)}</a>` : escapeHtml(skill.name)}</li>`
  }).join('')
  return [{ path: ctx.path(ctx.site.hub.slug), pageKey: 'hub', title: ctx.site.hub.title, description: ctx.site.hub.title, body: `<main><h1>${escapeHtml(ctx.site.hub.title)}</h1><ol>${steps}</ol></main>`, scripts: ['track'] }]
}
