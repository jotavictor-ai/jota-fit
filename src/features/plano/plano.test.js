import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { PlanoCard } from './PlanoCard'
import { PlanosPage } from './PlanosPage'

const planoState = vi.hoisted(() => ({
  plano: 'gratis',
  carregando: false,
  erro: null,
  refetch: vi.fn(),
}))

vi.mock('@/lib/plano/acesso', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    usePlano: () => planoState,
  }
})

function render(component, initialEntries = ['/planos']) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries }, component))
}

beforeEach(() => {
  planoState.plano = 'gratis'
  planoState.carregando = false
  planoState.erro = null
  planoState.refetch = vi.fn()
})

describe('PlanoCard', () => {
  test('mostra o plano atual e o atalho para /planos', () => {
    const html = render(createElement(PlanoCard, { uid: 'ana' }), ['/perfil'])
    expect(html).toContain('Seu plano:')
    expect(html).toContain('Grátis')
    expect(html).toContain('href="/planos"')
  })

  test('destaca quando a conta é Pro', () => {
    planoState.plano = 'pro'
    const html = render(createElement(PlanoCard, { uid: 'ana' }), ['/perfil'])
    expect(html).toContain('Pro')
    expect(html).toContain('Refeição por foto liberada')
  })
})

describe('PlanosPage', () => {
  test('exibe os três planos, a promessa do grátis e Em breve sem preço nem cobrança', () => {
    const html = render(createElement(PlanosPage))
    expect(html).toContain('Tudo o que você já usa continua grátis')
    expect(html).toContain('Grátis')
    expect(html).toContain('Pro')
    expect(html).toContain('Equipe')
    expect(html).toContain('Seu plano')
    expect(html).toContain('Em breve')
    expect(html).not.toMatch(/R\$|\$|US\$|assinar agora|pagar/i)
  })

  test('marca o plano Pro como atual quando a conta é Pro', () => {
    planoState.plano = 'pro'
    const html = render(createElement(PlanosPage))
    expect(html).toContain('Ativo na sua conta')
    expect(html).toContain('Incluído no seu plano')
  })

  test('mostra aviso de erro sem esconder os planos', () => {
    planoState.erro = Object.assign(new Error('offline'), { code: 'unavailable' })
    const html = render(createElement(PlanosPage))
    expect(html).toContain('Não consegui conferir seu plano agora')
    expect(html).toContain('Tentar de novo')
    expect(html).toContain('Grátis')
  })
})
