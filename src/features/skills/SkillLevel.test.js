import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { levelInfo } from '@/lib/skills/model'
import { SkillLevel } from './SkillLevel'

function textOf(xp, counts) {
  return renderToStaticMarkup(createElement(SkillLevel, {
    coachName: 'João',
    summary: { ...levelInfo(xp), total: 130, conquered: 0, pending: 0, pendingXp: 0, ...counts },
  })).replace(/<[^>]+>/g, ' ')
}

test('o saldo exclui o XP em validação e a contagem inclui o degrau já conquistado', () => {
  const text = textOf(30, { conquered: 3, pending: 2, pendingXp: 30 })
  expect(text).toContain('5 de 130 conquistadas')
  expect(text).toContain('30 XP')
  expect(text).toContain('2 conquistas em validação · 30 XP quando João validar')
  expect(text).toContain('Faltam 20 XP para o nível 2')
  expect(text).not.toContain('60 XP')
})

test('na virada de nível usa o saldo acumulado e a distância até o próximo', () => {
  const text = textOf(50, { conquered: 4 })
  expect(text).toContain('Nível 2')
  expect(text).toContain('50 XP')
  expect(text).toContain('Faltam 100 XP para o nível 3')
  expect(text).not.toContain('em validação')
})
