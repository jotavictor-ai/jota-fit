import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { EXPLORER_OWNER_EMAIL, isExplorerOwner } from './owner.js'
import {
  aggregateExplorerStats,
  buildCatalogPageIndex,
  formatInt,
  formatPct,
  periodRange,
  resolveOriginInfo,
  resolvePageInfo,
} from './stats.js'

const catalog = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../public/catalog/skills.v1.json'), 'utf8'))

describe('isExplorerOwner', () => {
  test('aceita só o e-mail do João verificado', () => {
    expect(isExplorerOwner({ email: EXPLORER_OWNER_EMAIL, emailVerified: true })).toBe(true)
    expect(isExplorerOwner({ email: '  JOAOVS.GONCALVES1@GMAIL.COM ', emailVerified: true })).toBe(true)
    expect(isExplorerOwner({ email: EXPLORER_OWNER_EMAIL, emailVerified: false })).toBe(false)
    expect(isExplorerOwner({ email: EXPLORER_OWNER_EMAIL })).toBe(false)
    expect(isExplorerOwner({ email: 'outro@gmail.com', emailVerified: true })).toBe(false)
    expect(isExplorerOwner(null)).toBe(false)
  })
})

describe('periodRange', () => {
  test('calcula janelas exatas para 7 dias, 30 dias e 8 semanas (segunda a domingo)', () => {
    const r7 = periodRange('7d', '2026-12-17')
    expect(r7.start).toBe('2026-12-11')
    expect(r7.end).toBe('2026-12-17')
    expect(r7.mode).toBe('day')
    expect(r7.buckets).toHaveLength(7)

    const r30 = periodRange('30d', '2026-12-17')
    expect(r30.start).toBe('2026-11-18')
    expect(r30.end).toBe('2026-12-17')
    expect(r30.mode).toBe('day')
    expect(r30.buckets).toHaveLength(30)

    // 2026-12-17 é quinta-feira; semana começa na segunda 2026-12-14.
    const r8w = periodRange('8w', '2026-12-17')
    expect(r8w.mode).toBe('week')
    expect(r8w.buckets).toHaveLength(8)
    expect(r8w.buckets[0]).toBe('2026-10-26')
    expect(r8w.buckets.at(-1)).toBe('2026-12-14')
    expect(r8w.start).toBe('2026-10-26')
  })
})

describe('resolvePageInfo e resolveOriginInfo', () => {
  test('traduz qualquer pageKey válida sem lista fixa (produção e prévia do muscle up)', () => {
    const index = buildCatalogPageIndex(catalog)

    // Páginas estáticas e hub
    expect(resolvePageInfo('inicio', index)).toEqual({ label: 'Início do mapa', kind: 'Página' })
    expect(resolvePageInfo('hub', index)).toEqual({ label: 'Escada da parada de mão', kind: 'Escada' })
    expect(resolvePageInfo('teste', index)).toEqual({ label: 'Teste de 1 minuto', kind: 'Teste' })
    expect(resolvePageInfo('sobre', index)).toEqual({ label: 'Sobre o mapa', kind: 'Página' })

    // Prévia do muscle-up (contrato FROZEN)
    expect(resolvePageInfo('hub-muscle-up', index)).toEqual({ label: 'Escada do muscle up', kind: 'Escada' })
    expect(resolvePageInfo('trilha-puxar-na-vertical', index)).toEqual({ label: 'Puxar na vertical', kind: 'Trilha' })
    expect(resolvePageInfo('musculo-costas', index)).toEqual({ label: 'Costas', kind: 'Músculo' })

    // Todas as 10 skills da parada de mão resolvem pelo catálogo real (inclusive slugs sem artigos)
    expect(resolvePageInfo('skill-parada-de-mao-livre', index)).toEqual({ label: 'Parada de mão livre', kind: 'Skill' })
    expect(resolvePageInfo('skill-flexao-com-corpo-a-frente', index)).toEqual({ label: 'Flexão com o corpo à frente', kind: 'Skill' })
    expect(resolvePageInfo('skill-pike-com-maos-no-alto', index)).toEqual({ label: 'Pike com as mãos no alto', kind: 'Skill' })
    expect(resolvePageInfo('skill-pike-com-pes-no-banco', index)).toEqual({ label: 'Pike com os pés no banco', kind: 'Skill' })
    expect(resolvePageInfo('skill-muscle-up', index)).toEqual({ label: 'Muscle up', kind: 'Skill' })

    // Qualquer pageKey futura desconhecida continua exibível e legível
    expect(resolvePageInfo('skill-nova-progressao-futura', index)).toEqual({ label: 'Nova progressao futura', kind: 'Skill' })
    expect(resolvePageInfo('hub-front-lever', index)).toEqual({ label: 'Escada: Front lever', kind: 'Escada' })
    expect(resolvePageInfo('guia-especial', index)).toEqual({ label: 'Guia especial', kind: 'Página' })
  })

  test('separa QR por campanha (QR da Ápice para apice) e nomeia os 5 canais', () => {
    expect(resolveOriginInfo('google')).toMatchObject({ key: 'google', label: 'Google', subtitle: null })
    expect(resolveOriginInfo('instagram')).toMatchObject({ key: 'instagram', label: 'Instagram', subtitle: null })
    expect(resolveOriginInfo('direto')).toMatchObject({ key: 'direto', label: 'Direto', subtitle: null })
    expect(resolveOriginInfo('outro')).toMatchObject({ key: 'outro', label: 'Outro', subtitle: null })
    expect(resolveOriginInfo('qr')).toMatchObject({ key: 'qr', label: 'QR Code', subtitle: null })
    expect(resolveOriginInfo('qr', 'apice')).toMatchObject({ key: 'qr:apice', label: 'QR da Ápice', subtitle: 'QR Code' })
    expect(resolveOriginInfo('qr', 'feira-natal')).toMatchObject({ key: 'qr:feira-natal', label: 'QR: Feira natal', subtitle: 'QR Code' })
    // Campanha ignorada se canal não for qr
    expect(resolveOriginInfo('google', 'apice')).toMatchObject({ key: 'google', label: 'Google', campaign: null })
  })
})

describe('aggregateExplorerStats', () => {
  const sampleDocs = [
    // Fora da janela de 7 dias (mas dentro de 30d e 8w)
    { date: '2026-12-01', event: 'visita', page: 'hub', channel: 'google', count: 40 },
    { date: '2026-12-01', event: 'clique', page: 'hub', channel: 'google', count: 10 },
    { date: '2026-12-01', event: 'conta', page: 'hub', channel: 'google', count: 3 },
    // Dentro de 7 dias (2026-12-11 .. 2026-12-17)
    { date: '2026-12-15', event: 'visita', page: 'hub', channel: 'qr', campaign: 'apice', count: 25 },
    { date: '2026-12-15', event: 'clique', page: 'hub', channel: 'qr', campaign: 'apice', count: 8 },
    { date: '2026-12-15', event: 'conta', page: 'hub', channel: 'qr', campaign: 'apice', count: 2 },
    { date: '2026-12-16', event: 'visita', page: 'teste', channel: 'instagram', count: 15 },
    { date: '2026-12-16', event: 'teste', page: 'teste', channel: 'instagram', count: 11 },
    { date: '2026-12-16', event: 'clique', page: 'teste', channel: 'instagram', count: 4 },
    { date: '2026-12-16', event: 'conta', page: 'teste', channel: 'instagram', count: 1 },
    { date: '2026-12-17', event: 'visita', page: 'skill-parada-de-mao-livre', channel: 'google', count: 10 },
    { date: '2026-12-17', event: 'visita', page: 'hub-muscle-up', channel: 'qr', campaign: 'academia-norte', count: 5 },
    { date: '2026-12-17', event: 'visita', page: 'inicio', channel: 'direto', count: 5 },
    // Documento antigo fora até de 8 semanas (deve ser ignorado)
    { date: '2026-09-01', event: 'visita', page: 'inicio', channel: 'google', count: 999 },
  ]

  test('agrega 7 dias por dia, origem, campanha e página e calcula taxas simples', () => {
    const view = aggregateExplorerStats(sampleDocs, { periodId: '7d', today: '2026-12-17', catalog })
    expect(view.hasData).toBe(true)
    expect(view.totals).toEqual({ visita: 60, clique: 12, teste: 11, conta: 3, total: 86 })
    expect(view.rates.cliquePorVisita).toBeCloseTo(12 / 60)
    expect(view.rates.contaPorClique).toBeCloseTo(3 / 12)
    expect(formatPct(view.rates.cliquePorVisita)).toBe('20%')
    expect(formatPct(view.rates.contaPorClique)).toBe('25%')
    expect(formatInt(1250)).toBe('1.250')

    // Origens separadas por campanha de QR
    expect(view.origins.map((o) => [o.key, o.label, o.visita, o.conta])).toEqual([
      ['qr:apice', 'QR da Ápice', 25, 2],
      ['instagram', 'Instagram', 15, 1],
      ['google', 'Google', 10, 0],
      ['qr:academia-norte', 'QR: Academia norte', 5, 0],
      ['direto', 'Direto', 5, 0],
    ])

    // Páginas com nomes legíveis
    expect(view.pages.map((p) => [p.pageKey, p.label, p.visita, p.clique, p.teste, p.conta])).toEqual([
      ['hub', 'Escada da parada de mão', 25, 8, 0, 2],
      ['teste', 'Teste de 1 minuto', 15, 4, 11, 1],
      ['skill-parada-de-mao-livre', 'Parada de mão livre', 10, 0, 0, 0],
      ['hub-muscle-up', 'Escada do muscle up', 5, 0, 0, 0],
      ['inicio', 'Início do mapa', 5, 0, 0, 0],
    ])

    // Série de 7 dias com dias vazios zerados e pico no dia 15/12
    expect(view.series).toHaveLength(7)
    expect(view.series.find((d) => d.key === '2026-12-15')).toMatchObject({ visita: 25, conta: 2 })
    expect(view.series.find((d) => d.key === '2026-12-12')).toMatchObject({ visita: 0, conta: 0 })
    expect(view.peak.key).toBe('2026-12-15')
  })

  test('agrega 30 dias incluindo documentos mais antigos da janela e ignorando fora dela', () => {
    const view = aggregateExplorerStats(sampleDocs, { periodId: '30d', today: '2026-12-17', catalog })
    expect(view.totals).toEqual({ visita: 100, clique: 22, teste: 11, conta: 6, total: 139 })
    expect(view.series).toHaveLength(30)
    expect(view.peak.key).toBe('2026-12-01')
  })

  test('agrega por semana (8 semanas) somando dias na semana ISO certa', () => {
    const view = aggregateExplorerStats(sampleDocs, { periodId: '8w', today: '2026-12-17', catalog })
    expect(view.series).toHaveLength(8)
    // Semana de 2026-12-14 inclui dias 15, 16 e 17
    const currentWeek = view.series.at(-1)
    expect(currentWeek.start).toBe('2026-12-14')
    expect(currentWeek.end).toBe('2026-12-17')
    expect(currentWeek.isCurrent).toBe(true)
    expect(currentWeek.visita).toBe(60)
    expect(currentWeek.conta).toBe(3)
    // Semana de 2026-11-30 inclui 2026-12-01
    const dec1Week = view.series.find((w) => w.start === '2026-11-30')
    expect(dec1Week.visita).toBe(40)
    expect(dec1Week.conta).toBe(3)
  })

  test('estado vazio retorna hasData false e taxas nulas (formatadas como -)', () => {
    const view = aggregateExplorerStats([], { periodId: '7d', today: '2026-12-17', catalog })
    expect(view.hasData).toBe(false)
    expect(view.totals).toEqual({ visita: 0, clique: 0, teste: 0, conta: 0, total: 0 })
    expect(view.rates).toEqual({ cliquePorVisita: null, contaPorClique: null })
    expect(formatPct(view.rates.cliquePorVisita)).toBe('-')
    expect(view.origins).toEqual([])
    expect(view.pages).toEqual([])
    expect(view.series).toHaveLength(7)
  })
})
