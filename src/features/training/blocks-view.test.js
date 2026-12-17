import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, test, vi } from 'vitest'
import { keys as studentKeys } from '@/features/students/queries'
import { blockMeta } from '@/lib/program/blocks'
import { DayPage } from './DayPage'
import { TrainingPage } from './TrainingPage'
import { trainingKeys } from './queries'
import { ExerciseHeader } from './session/ExercisePanel'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' }, profile: { name: 'Ana' } }) }))

const ex = (name, group = 'Peito', tracking = 'weight_reps') => ({
  name,
  group,
  primary: ['chest'],
  secondary: [],
  view: 'anterior',
  focus: 'upper',
  equipment: 'Barra',
  tracking,
})

const blockedDay = {
  id: 'dA',
  name: 'Treino A',
  focus: 'Corpo inteiro',
  items: [
    { id: 'i1', exerciseId: 'push-up', block: 'skill', ex: ex('Flexão', 'Peito', 'reps'), sets: 3, repMin: 10, repMax: 10, restSec: 90 },
    { id: 'i2', exerciseId: 'bench', block: 'forca', ex: ex('Supino reto'), sets: 3, repMin: 5, repMax: 8, restSec: 120 },
    { id: 'i3', exerciseId: 'row', block: 'musculo', groupId: 'g1', ex: ex('Remada baixa', 'Costas'), sets: 3, repMin: 8, repMax: 12, restSec: 90 },
    { id: 'i4', exerciseId: 'raise', block: 'musculo', groupId: 'g1', ex: ex('Elevação lateral', 'Ombros'), sets: 3, repMin: 8, repMax: 12, restSec: 60 },
    { id: 'i5', exerciseId: 'prancha', block: 'core', ex: ex('Prancha', 'Abdômen', 'duration'), sets: 1, durationSec: 60, restSec: 60 },
  ],
}

const legacyDay = {
  id: 'd1',
  name: 'Treino A',
  focus: 'Peito e tríceps',
  items: [
    { id: 'i1', exerciseId: 'bench', ex: ex('Supino reto'), sets: 4, repMin: 8, repMax: 10, restSec: 90 },
  ],
}

function renderWithClient(element, route = '/treino', setup) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  setup(client)
  try {
    return renderToStaticMarkup(
      createElement(QueryClientProvider, { client },
        createElement(MemoryRouter, { initialEntries: [route] }, element)),
    )
  } finally {
    client.clear()
  }
}

describe('renderização em 4 blocos e retrocompatibilidade', () => {
  test('TrainingPage com blocos mostra os 4 blocos e Trocar plano; programa do personal e antigo ficam iguais a hoje', () => {
    const withBlocks = renderWithClient(createElement(TrainingPage), '/treino', (client) => {
      client.setQueryData(trainingKeys.active('ana'), { id: 'p1', name: 'Corpo inteiro', plan: 'corpo-inteiro-3x', createdBy: 'ana', days: [blockedDay] })
      client.setQueryData(trainingKeys.activeSession('ana'), null)
      client.setQueryData(studentKeys.coaches('ana'), [])
    })
    expect(withBlocks).toContain('Estrutura dos 4 blocos')
    expect(withBlocks).toContain('Calistenia')
    expect(withBlocks).toContain('Base pesada')
    expect(withBlocks).toContain('Academia')
    expect(withBlocks).toContain('Trocar plano')

    const coachProgram = renderWithClient(createElement(TrainingPage), '/treino', (client) => {
      client.setQueryData(trainingKeys.active('ana'), { id: 'pCoach', name: 'Treino do João', createdBy: 'joao', createdByName: 'João', days: [legacyDay] })
      client.setQueryData(trainingKeys.activeSession('ana'), null)
      client.setQueryData(studentKeys.coaches('ana'), [{ personalUid: 'joao', status: 'active', personalName: 'João' }])
    })
    expect(coachProgram).not.toContain('Estrutura dos 4 blocos')
    expect(coachProgram).not.toContain('Trocar plano')

    const legacyOwn = renderWithClient(createElement(TrainingPage), '/treino', (client) => {
      client.setQueryData(trainingKeys.active('ana'), { id: 'pOld', name: 'Meu treino antigo', createdBy: 'ana', days: [legacyDay] })
      client.setQueryData(trainingKeys.activeSession('ana'), null)
      client.setQueryData(studentKeys.coaches('ana'), [])
    })
    expect(legacyOwn).not.toContain('Estrutura dos 4 blocos')
    expect(legacyOwn).not.toContain('Trocar plano')
  })

  test('DayPage agrupa itens com block em 4 cards fixos mantendo bi-set, e sem block fica em lista simples', () => {
    const routes = createElement(Routes, null, createElement(Route, { path: '/treino/dia/:dayId', element: createElement(DayPage) }))

    const blockedHtml = renderWithClient(routes, '/treino/dia/dA', (client) => {
      // Sem ladderTrack e sem skill/core dinâmicos? Aqui blockedDay tem skill e core: injetamos catálogo vazio para resolução síncrona?
      // Mais limpo: usamos um dia com forca + musculo (bi-set) sem precisar de query assíncrona de skill!
      const syncBlocked = {
        ...blockedDay,
        items: blockedDay.items.filter((it) => it.block === 'forca' || it.block === 'musculo'),
      }
      client.setQueryData(trainingKeys.active('ana'), { id: 'p1', name: 'Plano', createdBy: 'ana', days: [syncBlocked] })
      client.setQueryData(trainingKeys.activeSession('ana'), null)
    })
    const order = ['bloco-skill', 'bloco-forca', 'bloco-musculo', 'bloco-core'].map((id) => blockedHtml.indexOf(id))
    expect(order.every((pos) => pos >= 0)).toBe(true)
    expect(order[0]).toBeLessThan(order[1])
    expect(order[1]).toBeLessThan(order[2])
    expect(order[2]).toBeLessThan(order[3])
    expect(blockedHtml).toContain('BI-SET')

    const legacyHtml = renderWithClient(routes, '/treino/dia/d1', (client) => {
      client.setQueryData(trainingKeys.active('ana'), { id: 'pOld', name: 'Antigo', createdBy: 'ana', days: [legacyDay] })
      client.setQueryData(trainingKeys.activeSession('ana'), null)
    })
    expect(legacyHtml).not.toContain('bloco-skill')
    expect(legacyHtml).toContain('Supino reto')
  })

  test('ExerciseHeader exibe selo do bloco quando existe e omite quando ausente', () => {
    const exercise = { itemId: 'i1', exerciseId: 'bench', ex: ex('Supino reto'), target: { sets: 3, repMin: 5, repMax: 8, restSec: 120 }, sets: [] }
    const withBlock = renderToStaticMarkup(createElement(ExerciseHeader, { exercise, block: blockMeta('forca') }))
    expect(withBlock).toContain('Base pesada')
    expect(withBlock).toContain('Força')

    const withoutBlock = renderToStaticMarkup(createElement(ExerciseHeader, { exercise }))
    expect(withoutBlock).not.toContain('Base pesada')
  })
})
