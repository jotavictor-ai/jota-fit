import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import rawSkills from '../../../public/catalog/skills.v1.json'
import { indexCatalog } from '@/lib/skills/catalog'
import { TodayTraining } from './TodayTraining'
import { trainingKeys } from '@/features/training/queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' } }) }))

const day = { id: 'a', name: 'Treino A', focus: 'Força', items: [{ id: 'i1', exerciseId: 'supino', ex: { name: 'Supino', tracking: 'weight_reps', primary: ['chest'], secondary: [] }, sets: 3, repMin: 8, repMax: 10, restSec: 90 }] }

function render(client, props = {}) {
  return renderToStaticMarkup(createElement(QueryClientProvider, { client },
    createElement(MemoryRouter, null, createElement(TodayTraining, { today: '2026-12-06', ...props }))))
}

test('herói do treino de hoje abre a sessão em um toque com intenção de iniciar', () => {
  const client = new QueryClient()
  try {
    client.setQueryData(trainingKeys.active('ana'), { id: 'p1', name: 'Semana', days: [day] })
    client.setQueryData(trainingKeys.activeSession('ana'), null)
    client.setQueryData(trainingKeys.stats('ana'), { totalSessions: 0, recent: [], calendar: {} })
    const html = render(client)
    expect(html).toContain('Treino de hoje')
    expect(html).toContain('Treino A')
    expect(html).toMatch(/>3<\/span> séries/)
    expect(html).toContain('href="/treino/sessao/a"')
    expect(html).toContain('Começar treino')
    expect(html).not.toContain('Próximo passo por bloco')
  } finally { client.clear() }
})

test('programa com 4 blocos mostra um próximo passo por bloco com a regra à vista no Hoje', () => {
  const client = new QueryClient()
  const catalog = indexCatalog(rawSkills)
  const blockedDay = {
    id: 'dA',
    name: 'Push A',
    focus: 'Empurrar para cima',
    ladderTrack: 'empurrar-cima',
    items: [
      { id: 'i1', exerciseId: 'flexao-ombro-frente', block: 'skill', ex: { name: 'Flexão com o corpo à frente', tracking: 'reps', primary: ['chest'], secondary: [] }, sets: 3, repMin: 8, repMax: 8, restSec: 90 },
      { id: 'i2', exerciseId: 'barbell-bench-press', block: 'forca', ex: { name: 'Supino reto com barra', tracking: 'weight_reps', primary: ['chest'], secondary: [] }, sets: 3, repMin: 5, repMax: 8, restSec: 120 },
      { id: 'i3', exerciseId: 'dumbbell-lateral-raise', block: 'musculo', ex: { name: 'Elevação lateral com halteres', tracking: 'weight_reps', primary: ['front-deltoids'], secondary: [] }, sets: 3, repMin: 8, repMax: 12, restSec: 60 },
      { id: 'i4', exerciseId: 'prancha', block: 'core', ex: { name: 'Prancha', tracking: 'duration', primary: ['abs'], secondary: [] }, sets: 1, durationSec: 60, restSec: 60 },
    ],
  }
  try {
    client.setQueryData(trainingKeys.active('ana'), { id: 'p1', name: 'Push, Pull e Pernas', plan: 'ppl-5-6x', days: [blockedDay] })
    client.setQueryData(trainingKeys.activeSession('ana'), null)
    client.setQueryData(trainingKeys.stats('ana'), { totalSessions: 0, recent: [], calendar: {} })
    const html = render(client, { skillsView: { catalog, progress: { skills: {} } } })
    expect(html).toContain('Próximo passo por bloco')
    expect(html).toContain('3 × 8 limpas libera o próximo')
    expect(html).toContain('Bateu 8 em todas: sobe a carga')
    expect(html).toContain('Bateu 12 em todas: sobe a carga')
    expect(html).toContain('60 s limpos libera o próximo')
  } finally { client.clear() }
})
