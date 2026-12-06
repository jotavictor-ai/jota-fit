import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { HowTo } from './SkillPage'

const skill = { id: 'esquadro', name: 'Esquadro', cues: ['Estenda as pernas.'], commonErrors: [], muscles: { primary: ['abs'], secondary: [] } }
const render = (media) => renderToStaticMarkup(createElement(HowTo, { skill: { ...skill, media } }))

test('a demonstração precede as dicas e preserva o mapa muscular; com movimento reduzido oferece o pôster', () => {
  const html = render({ loop: 'esquadro.mp4', poster: 'esquadro.webp' })
  expect(html).toContain('alt="Demonstração de Esquadro"')
  expect(html).toContain('src="/media/skills/esquadro.webp"')
  expect(html.indexOf('aria-label="Demonstração"')).toBeLessThan(html.indexOf('aria-label="Dicas de execução"'))
  expect(html).toContain('aria-label="Músculos"')
  expect(html).not.toContain('<video')
})

test('sem mídia utilizável as dicas e o mapa ficam disponíveis, sem player nem seção vazia', () => {
  for (const media of [undefined, {}, { loop: '/outros/video.mp4' }, { loop: 'esquadro.mp4' }]) {
    const html = render(media)
    expect(html).not.toContain('aria-label="Demonstração"')
    expect(html).toContain('Estenda as pernas.')
    expect(html).toContain('aria-label="Músculos"')
    expect(html).toContain('<svg')
  }
})
