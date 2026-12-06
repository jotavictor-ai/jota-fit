import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { storedSummary } from '@/lib/skills/model'
import { conquestFeedback } from './conquestFeedback'
import { LevelUp } from './LevelUp'

const skill = { id: 'apoio', name: 'Apoio', track: 'base', prereqs: [], xp: 10, kind: 'hold', target: { value: 10 } }
const previous = { ...skill, id: 'anterior', xp: 40 }
const child = { ...skill, id: 'depois', prereqs: [skill.id] }
const skills = [previous, skill, child]
const catalog = {
  skills, byId: new Map(skills.map((item) => [item.id, item])),
  trackById: new Map([['base', { short: 'Base', icon: 'base' }]]), children: new Map([[skill.id, [child.id]]]),
}
const won = { status: 'conquistada', achievedAt: '2026-01-10' }

function feedback(next, entry, coachSince) {
  const progress = { xp: 900, skills: { anterior: { ...won, achievedAt: '2025-12-01' }, apoio: entry } }
  const context = { coachSince }
  const { xp } = storedSummary(catalog, { skills: { ...progress.skills, apoio: next } }, context)
  return conquestFeedback(catalog, progress, context, skill, next, xp)
}

test('uma conquista sem personal celebra a variação real do saldo e a mudança de nível', () => {
  const data = feedback(won)
  expect(data.before.xp).toBe(40)
  expect(data.after.level).toBe(2)
  expect(data.unlocks).toEqual([child])
  const html = renderToStaticMarkup(createElement(LevelUp, { data }))
  expect(html).toContain('+10 XP')
  expect(html).toContain('Subiu para o nível 2')
})

test('a conquista em validação mostra o XP pendente sem anunciar ganho ou mudar de nível', () => {
  const data = feedback(won, null, '2026-01-01')
  expect(data.pending).toBe(true)
  expect(data.after).toEqual(data.before)
  const html = renderToStaticMarkup(createElement(LevelUp, { data, coachName: 'João' }))
  expect(html).toContain('10 XP em validação')
  expect(html).toContain('O XP entra quando João validar.')
  expect(html).not.toContain('+10 XP')
})

test('só celebra a passagem de ainda não conquistada para conquistada', () => {
  expect(feedback(won, won)).toBeNull()
  expect(feedback({ status: 'aguardando_tecnica' })).toBeNull()
  expect(feedback({ status: 'em_progresso' })).toBeNull()
  expect(feedback(null, won)).toBeNull()
})
