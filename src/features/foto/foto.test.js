import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { AI_CONSENT_VERSION } from '@/lib/foto/config'
import { LIMITES } from '@/lib/plano/acesso'
import { FotoRefeicaoEntry } from './FotoRefeicaoEntry'
import { FotoRefeicaoPage } from './FotoRefeicaoPage'

const mocks = vi.hoisted(() => ({
  ligada: false,
  plano: 'gratis',
  planoCarregando: false,
  planoErro: null,
  consent: null,
  consentPending: false,
  consentError: null,
  usage: 0,
  usagePending: false,
  usageError: null,
}))

vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { uid: 'ana', email: 'ana@teste.com' }, profile: { name: 'Ana' }, role: 'aluno' }),
}))

vi.mock('@/lib/foto/config', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    isFotoIaLigada: () => mocks.ligada,
  }
})

vi.mock('@/lib/plano/acesso', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    usePlano: () => ({
      plano: mocks.plano,
      carregando: mocks.planoCarregando,
      erro: mocks.planoErro,
      refetch: vi.fn(),
    }),
    useAcesso: (recurso) => ({
      permitido: actual.liberado(recurso, mocks.plano),
      plano: mocks.plano,
      carregando: mocks.planoCarregando,
    }),
  }
})

vi.mock('@/lib/foto/store', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useAiConsent: () => ({
      data: mocks.consent,
      isPending: mocks.consentPending,
      isError: Boolean(mocks.consentError),
      error: mocks.consentError,
      refetch: vi.fn(),
    }),
    useAiUsage: () => ({
      data: mocks.usage,
      isPending: mocks.usagePending,
      isError: Boolean(mocks.usageError),
      error: mocks.usageError,
      refetch: vi.fn(),
    }),
  }
})

vi.mock('@/features/food/queries', () => ({
  useFoodDay: () => ({ data: null, isPending: false, isError: false }),
}))

vi.mock('@/features/food/actions', () => ({
  useDayActions: () => ({ add: vi.fn() }),
}))

function render(element, initialEntries = ['/comida/foto']) {
  const client = new QueryClient()
  try {
    return renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(MemoryRouter, { initialEntries }, element),
      ),
    )
  } finally {
    client.clear()
  }
}

beforeEach(() => {
  mocks.ligada = false
  mocks.plano = 'gratis'
  mocks.planoCarregando = false
  mocks.planoErro = null
  mocks.consent = null
  mocks.consentPending = false
  mocks.consentError = null
  mocks.usage = 0
  mocks.usagePending = false
  mocks.usageError = null
})

describe('FotoRefeicaoEntry', () => {
  test('com IA desligada mostra "Refeição por foto · em breve"', () => {
    const html = render(createElement(FotoRefeicaoEntry, { uid: 'ana', date: '2026-12-18' }), ['/comida'])
    expect(html).toContain('Refeição por foto · em breve')
    expect(html).toContain('href="/comida/foto?date=2026-12-18"')
  })

  test('com IA ligada diferencia conta grátis (selo Pro) de conta Pro', () => {
    mocks.ligada = true
    const gratisHtml = render(createElement(FotoRefeicaoEntry, { uid: 'ana', date: '2026-12-18' }), ['/comida'])
    expect(gratisHtml).toContain('Refeição por foto')
    expect(gratisHtml).toContain('>Pro<')

    mocks.plano = 'pro'
    const proHtml = render(createElement(FotoRefeicaoEntry, { uid: 'ana', date: '2026-12-18' }), ['/comida'])
    expect(proHtml).toContain('Registrar por foto')
    expect(proHtml).not.toContain('>Pro<')
  })
})

describe('FotoRefeicaoPage estados', () => {
  test('desligada: explica honestamente em breve sem fingir resultado', () => {
    const html = render(createElement(FotoRefeicaoPage))
    expect(html).toContain('Em breve')
    expect(html).toContain('Voltar para Nutrição')
    expect(html).toContain('href="/planos"')
  })

  test('ligada + grátis: mostra o Pro com link para /planos', () => {
    mocks.ligada = true
    mocks.plano = 'gratis'
    const html = render(createElement(FotoRefeicaoPage))
    expect(html).toContain('Plano Pro')
    expect(html).toContain('Ver planos')
    expect(html).toContain('href="/planos"')
  })

  test('ligada + Pro sem consentimento: exige confirmação clara antes da primeira foto', () => {
    mocks.ligada = true
    mocks.plano = 'pro'
    mocks.consent = null
    const html = render(createElement(FotoRefeicaoPage))
    expect(html).toContain('Como sua foto é usada')
    expect(html).toContain('IA do Google')
    expect(html).toContain('não fica guardada no app')
    expect(html).toContain('Entendi e quero usar')
  })

  test('ligada + Pro com consentimento e saldo: mostra contador e botões de foto/galeria', () => {
    mocks.ligada = true
    mocks.plano = 'pro'
    mocks.consent = { version: AI_CONSENT_VERSION, acceptedAtMs: Date.now() }
    mocks.usage = 4
    const html = render(createElement(FotoRefeicaoPage))
    expect(html).toContain('56')
    expect(html).toContain('4 de 60 usadas')
    expect(html).toContain('Tirar foto')
    expect(html).toContain('Escolher da galeria')
    expect(html).toContain('Revogar consentimento')
  })

  test('ligada + Pro com limite atingido: mostra cota esgotada e atalhos grátis', () => {
    mocks.ligada = true
    mocks.plano = 'pro'
    mocks.consent = { version: AI_CONSENT_VERSION, acceptedAtMs: Date.now() }
    mocks.usage = LIMITES.fotosIaPorMesPro
    const html = render(createElement(FotoRefeicaoPage))
    expect(html).toContain('Limite mensal atingido')
    expect(html).toContain('60')
    expect(html).toContain('Escrever o que comi')
  })

  test('erro de leitura do plano mostra aviso honesto com tentar de novo', () => {
    mocks.ligada = true
    mocks.planoErro = Object.assign(new Error('offline'), { code: 'unavailable' })
    const html = render(createElement(FotoRefeicaoPage))
    expect(html).toContain('Não consegui conferir seu plano agora')
    expect(html).toContain('Tentar de novo')
  })
})
