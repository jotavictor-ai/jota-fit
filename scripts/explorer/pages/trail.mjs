// /calistenia/trilha/<slug>/. Dono: frente do gerador. FUNDAÇÃO: stub.
import { escapeHtml } from '../html.mjs'

export function render(ctx) {
  return (ctx.site.trails ?? []).map((trail) => {
    const track = ctx.trackById.get(trail.track)
    return { path: ctx.path(`trilha/${trail.slug}`), pageKey: `trilha-${trail.slug}`, title: track.name, description: track.description, body: `<main><h1>${escapeHtml(track.name)}</h1></main>`, scripts: ['track'] }
  })
}
