import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import { LoginPage } from './LoginPage'

vi.mock('./AuthProvider', () => ({ useAuth: () => ({ status: 'signedOut' }) }))
vi.mock('./useGoogleSignIn', () => ({ useGoogleSignIn: () => ({ phase: 'idle', busy: false, error: null, start: vi.fn() }) }))
vi.mock('./actions', () => ({ sendEmailLink: vi.fn(), retryCacheClear: vi.fn() }))

test('entrada avisa quando o IndexedDB não foi apagado e oferece nova tentativa', () => {
  const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/entrar?limpeza=pendente'] }, createElement(LoginPage)))
  expect(html.includes('Os dados deste aparelho ainda não foram apagados')).toBe(true)
  expect(html.includes('Feche outras abas do Jota Fit')).toBe(true)
  expect(html.includes('Tentar apagar de novo')).toBe(true)
})
