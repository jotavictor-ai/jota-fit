import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test, vi } from 'vitest'
import * as poseRender from '@/lib/pose/render'
import { OUTPUT } from '../../../scripts/skills-sources.mjs'
import { PoseFigure } from './PoseFigure'
import { SkillNode } from './SkillNode'

const catalog = JSON.parse(readFileSync(OUTPUT, 'utf8'))
const posedSkill = catalog.skills.find((skill) => skill.id === 'parada-livre')
const unposedSkill = catalog.skills.find((skill) => !skill.pose)
const bossSkill = { ...posedSkill, boss: true }

const renderNode = (props) => renderToStaticMarkup(createElement(SkillNode, props))

describe('SkillNode com figura de pose', () => {
  test('mostra a figura de pose nos 5 estados com as marcas certas e mantém aria-hidden', () => {
    const blocked = renderNode({ skill: posedSkill, state: 'bloqueada', size: 64 })
    expect(blocked).toContain('aria-hidden="true"')
    expect(blocked).toContain('jf-pose-node')
    expect(blocked).toContain('data-pose="true"')
    expect(blocked).toContain('jf-pose--bloqueada')
    expect(blocked).toContain('data-badge="bloqueada"')
    expect(blocked).not.toContain('data-badge="conquistada"')

    const open = renderNode({ skill: posedSkill, state: 'disponivel', size: 64, next: true })
    expect(open).toContain('aria-hidden="true"')
    expect(open).toContain('data-next="true"')
    expect(open).toContain('jf-pose--disponivel')
    expect(open).not.toContain('data-badge="bloqueada"')
    expect(open).not.toContain('data-badge="conquistada"')
    expect(open).not.toContain('data-badge="aguardando"')
    expect(open).not.toContain('data-badge="progresso"')

    const progress = renderNode({ skill: posedSkill, state: 'em_progresso', score: 0.67, size: 64 })
    expect(progress).toContain('aria-hidden="true"')
    expect(progress).toContain('jf-pose--em_progresso')
    expect(progress).toContain('stroke-dasharray=')
    expect(progress).toContain('data-badge="progresso"')
    expect(progress).toContain('67<span class="text-primary">%</span>')

    const waiting = renderNode({ skill: posedSkill, state: 'aguardando', size: 64 })
    expect(waiting).toContain('aria-hidden="true"')
    expect(waiting).toContain('jf-pose--conquistada')
    expect(waiting).toContain('data-badge="aguardando"')
    expect(waiting).not.toContain('data-badge="conquistada"')

    const done = renderNode({ skill: posedSkill, state: 'conquistada', size: 64 })
    expect(done).toContain('aria-hidden="true"')
    expect(done).toContain('jf-pose--conquistada')
    expect(done).toContain('data-badge="conquistada"')
    expect(done).not.toContain('data-badge="aguardando"')
  })

  test('mantém a coroa do chefão junto com a figura de pose e sem pose', () => {
    const withPose = renderNode({ skill: bossSkill, state: 'disponivel', size: 64 })
    expect(withPose).toContain('jf-pose-node')
    expect(withPose).toContain('data-badge="boss"')

    const withoutPose = renderNode({ skill: { ...unposedSkill, boss: true }, state: 'bloqueada', size: 34 })
    expect(withoutPose).not.toContain('jf-pose-node')
    expect(withoutPose).toContain('data-badge="boss"')
  })

  test('skill sem pose continua com o ícone original em todos os estados, sem erro', () => {
    for (const state of ['bloqueada', 'disponivel', 'em_progresso', 'aguardando', 'conquistada']) {
      const html = renderNode({ skill: unposedSkill, state, score: 0.5, size: 64 })
      expect(html).toContain('aria-hidden="true"')
      expect(html).not.toContain('jf-pose-node')
      expect(html).not.toContain('jf-pose--')
      if (state === 'em_progresso') expect(html).toContain('50<span')
      if (state === 'aguardando') expect(html).toContain('data-badge="aguardando"')
    }
  })

  test('usa a figura em 40, 44, 64 e 84 px e mantém o ícone original em 32, 34 e 36 px', () => {
    for (const size of [40, 44, 64, 84]) {
      const html = renderNode({ skill: posedSkill, state: 'disponivel', size })
      expect(html, `size=${size}`).toContain('jf-pose-node')
      expect(html, `size=${size}`).toContain('jf-pose--disponivel')
    }
    for (const size of [32, 34, 36]) {
      const html = renderNode({ skill: posedSkill, state: 'disponivel', size })
      expect(html, `size=${size}`).not.toContain('jf-pose-node')
      expect(html, `size=${size}`).not.toContain('jf-pose--')
    }
  })
})

describe('PoseFigure memorização', () => {
  test('memoriza o SVG por skill/pose, estado e tamanho sem recomputar', () => {
    const freshSkill = { ...posedSkill, pose: structuredClone(posedSkill.pose) }
    const spy = vi.spyOn(poseRender, 'renderPoseSvg')
    try {
      const first = renderToStaticMarkup(createElement(PoseFigure, { skill: freshSkill, state: 'conquistada', size: 51, decorative: true }))
      const second = renderToStaticMarkup(createElement(PoseFigure, { skill: freshSkill, state: 'conquistada', size: 51, decorative: true }))
      expect(first).toBe(second)
      expect(spy).toHaveBeenCalledTimes(1)

      renderToStaticMarkup(createElement(PoseFigure, { skill: freshSkill, state: 'disponivel', size: 51, decorative: true }))
      expect(spy).toHaveBeenCalledTimes(2)

      renderToStaticMarkup(createElement(PoseFigure, { skill: freshSkill, state: 'conquistada', size: 67, decorative: true }))
      expect(spy).toHaveBeenCalledTimes(3)

      // Hit de cache em combinações já vistas
      renderToStaticMarkup(createElement(PoseFigure, { skill: freshSkill, state: 'disponivel', size: 51, decorative: true }))
      expect(spy).toHaveBeenCalledTimes(3)
    } finally {
      spy.mockRestore()
    }
  })
})
