import { describe, expect, test } from 'vitest'
import {
  GOOGLE_LOST,
  GOOGLE_STUCK,
  GOOGLE_WAIT_MS,
  HOSTING_HOSTS,
  REDIRECT_TTL_MS,
  canFallBackToRedirect,
  clearGoogleRedirect,
  consumeGoogleRedirect,
  googleBusy,
  googleError,
  googleInitial,
  googleReducer,
  googleSignInMethod,
  googleWaitLimit,
  hasPendingGoogleRedirect,
  markGoogleRedirect,
  readDevice,
  resolveAuthDomain,
} from './auth-flow.js'

const ENV_DOMAIN = 'jota-fitnessapp.firebaseapp.com'
const at = (href) => new URL(href)

describe('resolveAuthDomain', () => {
  test('nos sites do Hosting, o login roda no próprio domínio', () => {
    expect(resolveAuthDomain(ENV_DOMAIN, at('https://jota-fit.web.app/entrar?next=%2Fconvite%2Fabc'))).toBe('jota-fit.web.app')
    expect(resolveAuthDomain(ENV_DOMAIN, at('https://jota-fitnessapp.web.app/'))).toBe('jota-fitnessapp.web.app')
    expect(HOSTING_HOSTS).toEqual(['jota-fit.web.app', 'jota-fitnessapp.web.app'])
  })

  test('localhost, preview e outros domínios ficam com o da env', () => {
    expect(resolveAuthDomain(ENV_DOMAIN, at('http://localhost:5173/entrar'))).toBe(ENV_DOMAIN)
    expect(resolveAuthDomain(ENV_DOMAIN, at('http://127.0.0.1:4191/'))).toBe(ENV_DOMAIN)
    expect(resolveAuthDomain(ENV_DOMAIN, at('https://jota-fit.vercel.app/'))).toBe(ENV_DOMAIN)
    expect(resolveAuthDomain(ENV_DOMAIN, at('https://jota-fit--pr12-abc123.web.app/'))).toBe(ENV_DOMAIN)
    expect(resolveAuthDomain(ENV_DOMAIN, at('https://jota-fit.web.app.golpe.com/'))).toBe(ENV_DOMAIN)
  })

  test('com emulador ou sem janela (node), nada muda', () => {
    expect(resolveAuthDomain(ENV_DOMAIN, at('https://jota-fit.web.app/'), { emulators: true })).toBe(ENV_DOMAIN)
    expect(resolveAuthDomain(ENV_DOMAIN, undefined)).toBe(ENV_DOMAIN)
    expect(resolveAuthDomain(undefined, at('http://localhost:5173/'))).toBeUndefined()
  })
})

const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.7390.41 Mobile/15E148 Safari/604.1',
  // iPadOS se apresenta como Mac (a diferença é o toque) e o Safari do Mac é igual, sem toque.
  macLike: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
  androidTablet: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
  linuxDesktop: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
}

// Janela falsa: só o que readDevice lê.
function fakeWindow({ userAgent, maxTouchPoints = 0, standalone, mobileHint, displayStandalone = false, coarse = false }) {
  return {
    navigator: { userAgent, maxTouchPoints, standalone, userAgentData: mobileHint === undefined ? undefined : { mobile: mobileHint } },
    matchMedia: (query) => ({
      matches: (query === '(display-mode: standalone)' && displayStandalone) || (query === '(pointer: coarse)' && coarse),
    }),
  }
}

const methodFor = (options) => googleSignInMethod(readDevice(fakeWindow(options)))

describe('googleSignInMethod: celular vai por redirect, desktop por popup', () => {
  test('iPhone (Safari e Chrome) usa redirect', () => {
    expect(methodFor({ userAgent: UA.iphone, maxTouchPoints: 5, coarse: true })).toBe('redirect')
    expect(methodFor({ userAgent: UA.iphoneChrome, maxTouchPoints: 5, coarse: true })).toBe('redirect')
  })

  test('app instalado no iPhone usa redirect', () => {
    expect(methodFor({ userAgent: UA.iphone, maxTouchPoints: 5, standalone: true, displayStandalone: true })).toBe('redirect')
  })

  test('iPad com cara de Mac usa redirect; Mac de verdade usa popup', () => {
    expect(methodFor({ userAgent: UA.macLike, maxTouchPoints: 5 })).toBe('redirect')
    expect(methodFor({ userAgent: UA.macLike, maxTouchPoints: 0 })).toBe('popup')
  })

  test('Android (celular, tablet e o Chrome dizendo que é celular) usa redirect', () => {
    expect(methodFor({ userAgent: UA.android, maxTouchPoints: 5, coarse: true })).toBe('redirect')
    expect(methodFor({ userAgent: UA.androidTablet, maxTouchPoints: 10, coarse: true })).toBe('redirect')
    expect(methodFor({ userAgent: UA.linuxDesktop, mobileHint: true })).toBe('redirect')
  })

  test('tablet no modo "site para computador" (toque como ponteiro principal) usa redirect', () => {
    expect(methodFor({ userAgent: UA.linuxDesktop, maxTouchPoints: 10, coarse: true })).toBe('redirect')
  })

  test('app instalado no computador usa redirect (popup sairia do app)', () => {
    expect(methodFor({ userAgent: UA.windows, displayStandalone: true })).toBe('redirect')
  })

  test('computador usa popup, inclusive notebook com tela de toque', () => {
    expect(methodFor({ userAgent: UA.windows })).toBe('popup')
    expect(methodFor({ userAgent: UA.windows, maxTouchPoints: 10, mobileHint: false })).toBe('popup')
    expect(methodFor({ userAgent: UA.linuxDesktop })).toBe('popup')
  })

  test('sem janela (node) não quebra', () => {
    expect(googleSignInMethod(readDevice({}))).toBe('popup')
  })
})

describe('erros conhecidos do login do Google', () => {
  test('popup barrado (ou sem suporte) cai para o redirect', () => {
    expect(canFallBackToRedirect({ code: 'auth/popup-blocked' })).toBe(true)
    expect(canFallBackToRedirect({ code: 'auth/operation-not-supported-in-this-environment' })).toBe(true)
    expect(canFallBackToRedirect({ code: 'auth/popup-closed-by-user' })).toBe(false)
    expect(canFallBackToRedirect({ code: 'auth/network-request-failed' })).toBe(false)
    expect(canFallBackToRedirect(undefined)).toBe(false)
  })

  test('fechar a janela ou desistir não mostra erro', () => {
    expect(googleError({ code: 'auth/popup-closed-by-user' })).toBeNull()
    expect(googleError({ code: 'auth/cancelled-popup-request' })).toBeNull()
    expect(googleError({ code: 'auth/user-cancelled' })).toBeNull()
    expect(googleError({ code: 'auth/redirect-cancelled-by-user' })).toBeNull()
  })

  test('"missing initial state" (Safari perdendo o estado na volta) vira "não terminou" com o link no e-mail', () => {
    const safari = new Error('Unable to process request due to missing initial state. This may happen if browser sessionStorage is inaccessible or accidentally cleared.')
    expect(googleError(safari)).toEqual(GOOGLE_LOST)
    expect(googleError({ code: 'auth/internal-error', message: 'Firebase: ... missing initial state ...' })).toEqual(GOOGLE_LOST)
    expect(googleError({ code: 'auth/no-auth-event' })).toEqual(GOOGLE_LOST)
    expect(GOOGLE_LOST.email).toBe(true)
  })

  test('sem rede: diz que é a conexão e não sugere o e-mail (também precisa de rede)', () => {
    const view = googleError({ code: 'auth/network-request-failed' })
    expect(view.message).toMatch(/Sem conexão/)
    expect(view.email).toBe(false)
  })

  test('popup barrado sem saída, domínio fora da lista e erro desconhecido têm texto em PT-BR', () => {
    expect(googleError({ code: 'auth/popup-blocked' }).message).toMatch(/bloqueou a janela do Google/)
    expect(googleError({ code: 'auth/unauthorized-domain' }).message).toMatch(/jota-fit\.web\.app/)
    expect(googleError({ code: 'auth/timeout' }).message).toMatch(/demorou/)
    const unknown = googleError(new Error('boom'))
    expect(unknown.message).toBe('Não deu certo agora. Tente de novo.')
    expect(unknown.email).toBe(true)
  })

  test('não sugere o e-mail quando ele não ajuda ou a mensagem já diz a saída', () => {
    for (const code of ['auth/unauthorized-domain', 'auth/operation-not-allowed', 'auth/user-disabled', 'auth/account-exists-with-different-credential']) {
      expect(googleError({ code }).email).toBe(false)
    }
    expect(googleError({ code: 'auth/internal-error' }).email).toBe(true)
    expect(googleError({ code: 'auth/too-many-requests' }).email).toBe(true)
  })

  test('nenhum texto fala em João', () => {
    const codes = ['auth/unauthorized-domain', 'auth/unauthorized-continue-uri', 'auth/operation-not-allowed', 'auth/user-disabled', 'resource-exhausted']
    for (const code of codes) expect(googleError({ code }).message).not.toMatch(/João/)
  })
})

// sessionStorage falso (e um que explode, como no modo privado antigo do Safari).
function memoryStorage() {
  const data = new Map()
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  }
}
const brokenStorage = {
  getItem: () => {
    throw new Error('SecurityError')
  },
  setItem: () => {
    throw new Error('QuotaExceededError')
  },
  removeItem: () => {
    throw new Error('SecurityError')
  },
}

describe('marcador da ida ao Google (redirect)', () => {
  const t0 = Date.UTC(2026, 9, 16, 10)

  test('vale por 10 minutos e some ao limpar', () => {
    const storage = memoryStorage()
    expect(hasPendingGoogleRedirect(storage, t0)).toBe(false)
    markGoogleRedirect(storage, t0)
    expect(hasPendingGoogleRedirect(storage, t0 + 60_000)).toBe(true)
    expect(hasPendingGoogleRedirect(storage, t0 + REDIRECT_TTL_MS)).toBe(false)
    clearGoogleRedirect(storage)
    expect(hasPendingGoogleRedirect(storage, t0 + 60_000)).toBe(false)
  })

  test('vale para uma carga só: a primeira depois da ida ao Google (a volta) lê e apaga', () => {
    const storage = memoryStorage()
    markGoogleRedirect(storage, t0)
    expect(consumeGoogleRedirect(storage, t0 + 5000)).toBe(true)
    // Sair e voltar para a tela de entrada mais tarde, na mesma aba, não acusa "não terminou".
    expect(consumeGoogleRedirect(storage, t0 + 60_000)).toBe(false)
    expect(consumeGoogleRedirect(brokenStorage, t0)).toBe(false)
  })

  test('lixo, relógio voltando e armazenamento bloqueado não travam a tela', () => {
    const storage = memoryStorage()
    storage.setItem('jotafit:googleRedirect', 'abc')
    expect(hasPendingGoogleRedirect(storage, t0)).toBe(false)
    markGoogleRedirect(storage, t0)
    expect(hasPendingGoogleRedirect(storage, t0 - 60_000)).toBe(false)
    expect(() => markGoogleRedirect(brokenStorage, t0)).not.toThrow()
    expect(hasPendingGoogleRedirect(brokenStorage, t0)).toBe(false)
    expect(() => clearGoogleRedirect(brokenStorage)).not.toThrow()
    expect(hasPendingGoogleRedirect(undefined, t0)).toBe(false)
  })
})

describe('botão do Google: nunca fica girando para sempre', () => {
  const t0 = 1_000_000
  const start = (state, method, now = t0) => googleReducer(state, { type: 'start', method, attempt: state.attempt + 1, now })

  test('idle → abrindo; o teto do redirect vira erro com o link no e-mail', () => {
    const opening = start(googleInitial(false, t0), 'redirect')
    expect(opening.phase).toBe('opening')
    expect(googleBusy(opening)).toBe(true)
    expect(googleWaitLimit(opening)).toBe(GOOGLE_WAIT_MS.redirect)
    const stuck = googleReducer(opening, { type: 'stuck', since: opening.since })
    expect(stuck.phase).toBe('error')
    expect(stuck.error).toEqual(GOOGLE_STUCK)
    expect(googleBusy(stuck)).toBe(false)
  })

  test('popup esquecido: o teto só destrava o botão, sem erro', () => {
    const opening = start(googleInitial(false, t0), 'popup')
    expect(googleWaitLimit(opening)).toBe(GOOGLE_WAIT_MS.popup)
    const stuck = googleReducer(opening, { type: 'stuck', since: opening.since })
    expect(stuck.phase).toBe('idle')
    expect(stuck.error).toBeNull()
  })

  test('volta do redirect: "Entrando..." até o resultado; sem resultado no teto, erro "não terminou"', () => {
    const returning = googleInitial(true, t0)
    expect(returning.phase).toBe('returning')
    expect(googleBusy(returning)).toBe(true)
    expect(googleWaitLimit(returning)).toBe(GOOGLE_WAIT_MS.returning)
    const lost = googleReducer(returning, { type: 'stuck', since: returning.since })
    expect(lost.error).toEqual(GOOGLE_LOST)
    const done = googleReducer(returning, { type: 'signed-in', now: t0 + 900 })
    expect(done.phase).toBe('done')
    expect(googleWaitLimit(done)).toBe(GOOGLE_WAIT_MS.done)
    expect(googleReducer(done, { type: 'stuck', since: done.since }).phase).toBe('idle')
  })

  test('toda fase de espera tem teto e o teto sempre solta o botão', () => {
    const states = [googleInitial(true, t0), start(googleInitial(false, t0), 'popup'), start(googleInitial(false, t0), 'redirect')]
    states.push(googleReducer(states[0], { type: 'signed-in', now: t0 + 10 }))
    for (const state of states) {
      expect(googleBusy(state)).toBe(true)
      expect(googleWaitLimit(state)).toBeGreaterThan(0)
      expect(googleBusy(googleReducer(state, { type: 'stuck', since: state.since }))).toBe(false)
    }
    expect(googleWaitLimit(googleInitial(false, t0))).toBeNull()
  })

  test('teto armado para outra tentativa não mexe na atual', () => {
    const first = start(googleInitial(false, t0), 'redirect')
    const cancelled = googleReducer(first, { type: 'cancelled', attempt: first.attempt })
    const second = start(cancelled, 'redirect', t0 + 5000)
    expect(googleReducer(second, { type: 'stuck', since: first.since })).toBe(second)
  })

  test('voltar para a aba destrava o popup aberto (depois de um respiro), mas não a volta do redirect', () => {
    const opening = start(googleInitial(false, t0), 'popup')
    expect(googleReducer(opening, { type: 'resume', now: t0 + 200 })).toBe(opening)
    const resumed = googleReducer(opening, { type: 'resume', now: t0 + 3000 })
    expect(resumed.phase).toBe('idle')
    expect(resumed.error).toBeNull()
    expect(googleReducer(opening, { type: 'resume', now: t0 + 100, force: true }).phase).toBe('idle')
    const returning = googleInitial(true, t0)
    expect(googleReducer(returning, { type: 'resume', now: t0 + 9000, force: true })).toBe(returning)
  })

  test('resposta atrasada de uma tentativa velha não derruba a nova; conta entrando sempre vale', () => {
    const first = start(googleInitial(false, t0), 'popup')
    const second = start(googleReducer(first, { type: 'resume', now: t0 + 3000 }), 'popup', t0 + 4000)
    expect(googleReducer(second, { type: 'cancelled', attempt: first.attempt })).toBe(second)
    expect(googleReducer(second, { type: 'failed', attempt: first.attempt, error: GOOGLE_LOST })).toBe(second)
    expect(googleReducer(second, { type: 'signed-in', now: t0 + 5000 }).phase).toBe('done')
  })

  test('popup barrado segue por redirect e ganha o teto do redirect', () => {
    const opening = start(googleInitial(false, t0), 'popup')
    const redirecting = googleReducer(opening, { type: 'redirect', attempt: opening.attempt, now: t0 + 50 })
    expect(redirecting.method).toBe('redirect')
    expect(googleWaitLimit(redirecting)).toBe(GOOGLE_WAIT_MS.redirect)
  })

  test('erro e "tentar de novo"', () => {
    const opening = start(googleInitial(false, t0), 'redirect')
    const failed = googleReducer(opening, { type: 'failed', attempt: opening.attempt, error: { message: 'x', email: true } })
    expect(failed.phase).toBe('error')
    expect(googleBusy(failed)).toBe(false)
    const again = start(failed, 'redirect', t0 + 9000)
    expect(again.phase).toBe('opening')
    expect(again.error).toBeNull()
  })
})
