import { describe, expect, test } from 'vitest'
import { firstName, greeting, initials, prefersRedirect, todayLabel } from './utils.js'
import { errorMessage } from './errors.js'

describe('initials', () => {
  test('duas palavras viram duas letras', () => {
    expect(initials('João Victor Gonçalves')).toBe('JV')
  })
  test('uma palavra vira as duas primeiras letras', () => {
    expect(initials('ana')).toBe('AN')
  })
  test('sem nome usa o e-mail', () => {
    expect(initials('', 'beto@exemplo.com')).toBe('B')
    expect(initials(null, null)).toBe('?')
  })
})

test('firstName', () => {
  expect(firstName('  Ana Souza ')).toBe('Ana')
  expect(firstName(undefined)).toBe('')
})

test('greeting pelo horário', () => {
  expect(greeting(new Date(2026, 9, 15, 7))).toBe('Bom dia')
  expect(greeting(new Date(2026, 9, 15, 14))).toBe('Boa tarde')
  expect(greeting(new Date(2026, 9, 15, 21))).toBe('Boa noite')
  expect(greeting(new Date(2026, 9, 15, 2))).toBe('Boa noite')
})

test('todayLabel em PT-BR com maiúscula', () => {
  expect(todayLabel(new Date(2026, 9, 15, 12))).toBe('Quinta-feira, 15 de outubro')
})

describe('prefersRedirect', () => {
  const env = (coarse, userAgent) => ({ matchMedia: () => ({ matches: coarse }), navigator: { userAgent } })
  test('celular usa redirect', () => {
    expect(prefersRedirect(env(true, 'Mozilla/5.0 (iPhone)'))).toBe(true)
    expect(prefersRedirect(env(false, 'Mozilla/5.0 (Linux; Android 14) Mobile'))).toBe(true)
  })
  test('desktop usa popup', () => {
    expect(prefersRedirect(env(false, 'Mozilla/5.0 (Windows NT 10.0)'))).toBe(false)
  })
})

describe('errorMessage', () => {
  test('traduz erros conhecidos', () => {
    expect(errorMessage({ code: 'auth/network-request-failed' })).toMatch(/Sem conexão/)
    expect(errorMessage({ code: 'auth/expired-action-code' })).toMatch(/expirou/)
  })
  test('fechar o popup não mostra erro', () => {
    expect(errorMessage({ code: 'auth/popup-closed-by-user' })).toBeNull()
  })
  test('erro desconhecido tem mensagem genérica', () => {
    expect(errorMessage(new Error('x'))).toBe('Não deu certo agora. Tente de novo.')
    expect(errorMessage({ code: 'toString' })).toBe('Não deu certo agora. Tente de novo.')
  })
})
