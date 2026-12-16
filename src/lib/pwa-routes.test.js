import { expect, test } from 'vitest'
import { SW_NAVIGATE_DENYLIST, swServesAppAt } from './pwa-routes.js'

test('o service worker nunca responde o login do Google nem a config do Firebase com o app', () => {
  for (const path of ['/__/auth/handler', '/__/auth/handler?apiKey=x&authType=signInViaRedirect', '/__/auth/iframe', '/__/firebase/init.json', '/api/summary']) {
    expect(swServesAppAt(path)).toBe(false)
  }
})

test('o service worker nunca responde o Explorer (/calistenia) com o app', () => {
  for (const path of ['/calistenia', '/calistenia/', '/calistenia?origem=qr-apice', '/calistenia/primeira-parada-de-mao/', '/calistenia/skill/x/']) {
    expect(swServesAppAt(path)).toBe(false)
  }
})

test('as telas do app continuam abrindo sem internet', () => {
  for (const path of ['/', '/entrar', '/entrar/link?mode=signIn', '/convite/abc', '/treino/sessao/d1', '/skills/x', '/skills/parada-livre', '/perfil', '/__x', '/calistenia-outro']) {
    expect(swServesAppAt(path)).toBe(true)
  }
  expect(SW_NAVIGATE_DENYLIST.every((pattern) => pattern instanceof RegExp)).toBe(true)
})
