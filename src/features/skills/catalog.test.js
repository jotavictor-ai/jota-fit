import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { OUTPUT } from '../../../scripts/skills-sources.mjs'
import { indexCatalog } from '@/lib/skills/catalog'
import { SkillsPage } from './SkillsPage'
import { skillKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'pessoa-local' } }) }))
vi.mock('@/features/students/queries', () => ({ useMyCoaches: () => ({ isSuccess: true, data: [] }) }))
vi.mock('@/lib/skills/store', () => ({ getSkillProgress: vi.fn() }))
vi.mock('@/lib/coach', () => ({ getStudentLink: vi.fn() }))

const catalog = indexCatalog(JSON.parse(readFileSync(OUTPUT, 'utf8')))

function abrir(trilha) {
  const client = new QueryClient()
  client.setQueryData(skillKeys.catalog, catalog)
  client.setQueryData(skillKeys.progress('pessoa-local'), { skills: {} })
  return renderToStaticMarkup(createElement(QueryClientProvider, { client },
    createElement(MemoryRouter, { initialEntries: [`/skills?trilha=${trilha}`] }, createElement(SkillsPage))))
}

test('a tela de Skills lista as dez trilhas do catálogo publicado', () => {
  const html = abrir('todas')
  expect(html).toContain('Todas as trilhas')
  for (const track of catalog.tracks) expect(html).toContain(`${track.name}: 0 de ${catalog.byTrack.get(track.id).length} skills conquistadas`)
})

test('a trilha abre na sequência decidida, inclusive onde o nível volta a baixar', () => {
  const html = abrir('empurrar-cima')
  const ids = [...html.matchAll(/<li id="skill-([^"]+)"/g)].map((match) => match[1])
  expect(ids).toHaveLength(24)
  expect(ids.slice(0, 3)).toEqual(['flexao-ombro-frente', 'flexao-escapular', 'chute-parada'])
  expect(ids.slice(14, 18)).toEqual(['hspu-straddle-elastico-grosso', 'hspu-straddle-elastico-medio', 'hspu-straddle-elastico-fino', 'hspu-straddle'])
  expect(html).toContain('Flexão com o corpo à frente')
})
