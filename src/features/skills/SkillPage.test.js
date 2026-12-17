import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, test, vi } from 'vitest'
import { OUTPUT } from '../../../scripts/skills-sources.mjs'
import { explorerKeys } from '@/lib/explorer/queries'
import { indexCatalog } from '@/lib/skills/catalog'
import { addAttempt, conquer } from '@/lib/skills/model'
import { skillKeys } from './queries'
import { SkillPage } from './SkillPage'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' }, profile: { name: 'Ana' } }) }))
vi.mock('@/features/students/queries', () => ({
  useMyCoaches: () => ({
    isSuccess: true,
    data: [{ status: 'active', personalName: 'João Victor', createdAt: new Date('2026-10-01T12:00:00Z') }],
  }),
}))
vi.mock('@/features/food/shared', () => ({ useToday: () => '2026-10-15' }))
vi.mock('@/features/training/queries', () => ({
  useCatalog: () => ({ data: null, isPending: false, isError: false }),
  useActiveProgram: () => ({ data: null }),
  useExerciseStats: () => ({ data: null }),
}))
vi.mock('@/lib/skills/store', () => ({ getSkillProgress: vi.fn(), saveSkillProgress: vi.fn() }))
vi.mock('@/lib/coach', () => ({ getStudentLink: vi.fn() }))
vi.mock('@/lib/explorer/store', () => ({ readExplorerEntry: vi.fn().mockResolvedValue(null), syncExplorerEntry: vi.fn() }))

const catalog = indexCatalog(JSON.parse(readFileSync(OUTPUT, 'utf8')))
const skill = (id) => catalog.byId.get(id)

function won(id, date) {
  const item = skill(id)
  return conquer(addAttempt(item, null, { date, value: item.target.value, sets: item.target.sets }), date)
}

const PROGRESS = {
  skills: {
    'flexao-inclinada': won('flexao-inclinada', '2026-09-05'),
    flexao: won('flexao', '2026-09-10'),
    'flexao-ombro-frente': won('flexao-ombro-frente', '2026-09-18'),
    'flexao-escapular': won('flexao-escapular', '2026-09-20'),
    'chute-parada': won('chute-parada', '2026-09-24'),
    'parada-parede-costas': won('parada-parede-costas', '2026-09-28'),
    'parada-parede-barriga': won('parada-parede-barriga', '2026-10-12'),
    'pike-inclinada': addAttempt(skill('pike-inclinada'), null, { date: '2026-10-13', value: 5, sets: 3 }),
  },
}

const QUIZ = {
  channel: 'direto',
  page: 'teste',
  originAt: '2026-10-02T12:00:00.000Z',
  quiz: {
    goal: 'parada-de-mao',
    start: {
      'empurrar-frente': 'flexao',
      'puxar-vertical': 'dead-hang',
      core: 'prancha',
      agachamento: 'agachamento',
    },
    answers: { flexoes: 8, barras: 0, prancha: 40, agachamentos: 20 },
    at: '2026-10-02T12:02:00.000Z',
  },
}

function renderSkill(path) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  client.setQueryData(skillKeys.catalog, catalog)
  client.setQueryData(skillKeys.progress('ana'), PROGRESS)
  client.setQueryData(explorerKeys.entry('ana'), QUIZ)
  try {
    return renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(
          MemoryRouter,
          { initialEntries: [path] },
          createElement(Routes, null, createElement(Route, { path: '/skills/:skillId', element: createElement(SkillPage) })),
        ),
      ),
    )
  } finally {
    client.clear()
  }
}

function sectionTitles(html) {
  return [...html.matchAll(/data-skill-section-title=""[^>]*>([^<]+)</g)].map((match) => match[1])
}

describe('SkillPage enxuta', () => {
  test('renderiza os 5 estados com figura de pose grande, linha de hoje, barra de critério e CTA certo', () => {
    // Bloqueada: mantém "Testar agora" e mostra pré-requisito
    const blocked = renderSkill('/skills/pike-elastico')
    expect(blocked).toContain('jf-skill-stage')
    expect(blocked).toContain('data-state="bloqueada"')
    expect(blocked).toContain('3 × 8')
    expect(blocked).toContain('com elástico')
    expect(blocked).toContain('Precisa de Pike com as mãos no alto')
    expect(blocked).toContain('Já consigo? Testar agora')

    // Disponível (com Na experiência do João)
    const available = renderSkill('/skills/parada-livre')
    expect(available).toContain('data-state="disponivel"')
    expect(available).toContain('3 × 10 s')
    expect(available).toContain('Nenhuma tentativa ainda')
    expect(available).toContain('Registrar tentativa')

    // Em progresso
    const inProgress = renderSkill('/skills/pike-inclinada')
    expect(inProgress).toContain('data-state="em_progresso"')
    expect(inProgress).toContain('Faltam 3 repetições por série')
    expect(inProgress).toContain('aria-valuenow="63"')

    // Aguardando validação
    const waiting = renderSkill('/skills/parada-parede-barriga')
    expect(waiting).toContain('data-state="aguardando"')
    expect(waiting).toContain('Aguardando João validar')
    expect(waiting).toContain('Compartilhar conquista')

    // Conquistada + selo "Seu degrau pelo teste" em flexao
    const conquered = renderSkill('/skills/flexao')
    expect(conquered).toContain('data-state="conquistada"')
    expect(conquered).toContain('Seu degrau pelo teste')
    expect(conquered).toContain('Conquistada em 10 de set')
  })

  test('seções abaixo da dobra começam recolhidas na ordem definida e preservam conteúdo', () => {
    const html = renderSkill('/skills/parada-livre')
    expect(sectionTitles(html)).toEqual([
      'Como fazer',
      'Erros comuns',
      'Progressões',
      'Histórico',
      'Na experiência do João',
      'Vem antes e libera',
    ])
    // Todas as 6 iniciam recolhidas
    expect(html.match(/aria-expanded="false"/g)).toHaveLength(6)
    expect(html).not.toContain('aria-expanded="true"')
    // Nada apagado: conteúdo das dicas, erros, experiência do João e caminho está presente no DOM
    expect(html).toContain(skill('parada-livre').cues[0])
    expect(html).toContain(skill('parada-livre').commonErrors[0])
    expect(html).toContain('Cada corpo tem seu tempo.')
    expect(html).toContain('Vêm antes')
    expect(html).toContain('Libera as próximas')
  })

  test('query ?aba=progressoes abre Progressões para preservar o retorno da tela de exercício', () => {
    const html = renderSkill('/skills/pike-inclinada?aba=progressoes')
    expect(html).toContain('id="skill-sec-btn-progressoes" type="button" aria-expanded="true"')
  })
})
