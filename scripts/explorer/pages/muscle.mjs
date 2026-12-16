// /calistenia/musculo/<slug>/. Dono: frente do gerador. FUNDAÇÃO: stub.
import { escapeHtml } from '../html.mjs'
import { renderBodyMap } from '../sections/bodymap.mjs'

export function render(ctx) {
  return (ctx.site.muscles ?? []).map((muscle) => {
    const skills = ctx.publishable.filter((skill) => [...skill.muscles.primary, ...skill.muscles.secondary].some((key) => muscle.regions.includes(key)))
    return { path: ctx.path(`musculo/${muscle.slug}`), pageKey: `musculo-${muscle.slug}`, title: muscle.label, description: muscle.label, body: `<main><h1>${escapeHtml(muscle.label)}</h1>${renderBodyMap(ctx, { skills, selected: muscle.regions })}</main>`, scripts: ['track', 'map'] }
  })
}
