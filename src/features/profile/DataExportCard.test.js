import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, test, vi } from 'vitest'
import { ProfilePage } from './ProfilePage'

const sessao = vi.hoisted(() => ({ user: null, profile: { name: 'Conta de teste' }, role: 'aluno' }))
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => sessao }))
vi.mock('@/lib/firebase', () => ({ auth: {}, db: {} }))
afterEach(() => vi.unstubAllGlobals())

function abrirPerfil(uid, papel) {
  sessao.user = { uid, email: uid + '@jotafit.test' }
  sessao.role = papel
  const cliente = new QueryClient()
  try {
    return renderToStaticMarkup(createElement(QueryClientProvider, { client: cliente },
      createElement(MemoryRouter, null, createElement(ProfilePage))))
  } finally {
    cliente.clear()
  }
}

test.each([['ana', 'aluno'], ['joao', 'personal']])('o Perfil de %s oferece a exportação a partir da própria conta', (uid, papel) => {
  const html = abrirPerfil(uid, papel)
  expect(html.includes('Seus dados'), 'seção de exportação no Perfil').toBe(true)
  expect(html.includes('CSV') && html.includes('JSON'), 'formatos explicados antes de exportar').toBe(true)
  expect(html.includes('Exportar meus dados')).toBe(true)
  expect(html).not.toContain(' download=')
})

test('ao reabrir o Perfil, a data e o tamanho aparecem só para quem exportou', () => {
  vi.stubGlobal('localStorage', { getItem: (chave) => chave === 'jotafit:ultima-exportacao:ana'
    ? JSON.stringify({ data: '2026-12-06T06:00:00.000Z', bytes: 12500 }) : null })
  const ana = abrirPerfil('ana', 'aluno')
  expect(ana.includes('Última exportação neste aparelho')).toBe(true)
  expect(ana).toContain('2026-12-06T06:00:00.000Z')
  expect(ana).toContain('12,5 kB')
  expect(abrirPerfil('joao', 'personal')).not.toContain('12,5 kB')
})
