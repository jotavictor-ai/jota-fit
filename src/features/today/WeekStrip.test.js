import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { isoWeekKey } from '@/lib/training/dates'
import { WeekStrip } from './WeekStrip'

test.each([[0, false], [125, true]])('a semana com %i kg mostra volume só quando houve carga', (volume, showVolume) => {
  const today = '2026-12-06'
  const stats = { calendar: { '2026-12': ['04', '05'] }, weekKey: isoWeekKey(today), weekSessions: 2, weekSets: 8, weekVolumeKg: volume }
  const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(WeekStrip, { stats, today })))
  expect(html).toContain('dias seguidos de treino')
  expect(html).toContain('Até ontem')
  expect(html).toContain('semana seguida')
  expect(html.includes(volume + ' kg')).toBe(showVolume)
})
