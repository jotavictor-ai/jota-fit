// /calistenia/skill/<slug>/ (uma por skill publicável). Dono: frente do gerador. FUNDAÇÃO: stub.
import { escapeHtml } from '../html.mjs'

export function render(ctx) {
  return ctx.publishable.map((skill) => ({
    path: ctx.skillPath(skill.id), pageKey: `skill-${ctx.site.slugs[skill.id]}`, title: skill.name, description: skill.criterion,
    body: `<main><h1>${escapeHtml(skill.name)}</h1>${ctx.poseSvg(skill.id) ?? ''}<p>${escapeHtml(skill.criterion)}</p><a data-cta href="${ctx.appSkillHref(skill.id)}">Começar essa progressão no Jota Fit</a></main>`,
    scripts: ['track'],
  }))
}
