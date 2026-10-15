// Login do Google (fase 9), sem Firebase: testado em auth-flow.test.js.
import { errorMessage } from './errors.js'
import { STORAGE_PREFIX } from './session.js'

// ---------- domínio do login ----------

// Sites do Firebase Hosting deste projeto. Neles o login do Google roda no próprio domínio (o Hosting serve
// /__/auth/handler e /__/auth/iframe em todo site): com o login em jota-fitnessapp.firebaseapp.com, o Safari do
// iPhone isolava o armazenamento do outro domínio e perdia o estado na volta ("missing initial state").
// O cliente OAuth precisa ter https://<host>/__/auth/handler nas URIs de redirecionamento (README).
export const HOSTING_HOSTS = ['jota-fit.web.app', 'jota-fitnessapp.web.app']

// authDomain da env (localhost, emulador, preview), trocado pelo host atual quando o app abre num site do Hosting.
export function resolveAuthDomain(envDomain, location, { emulators = false } = {}) {
  if (emulators || !HOSTING_HOSTS.includes(location?.hostname)) return envDomain
  return location.host
}

// ---------- popup ou redirect ----------

// O que importa do aparelho para escolher o jeito de entrar (da janela; nos testes, de uma falsa).
export function readDevice(win = globalThis) {
  const nav = win?.navigator ?? {}
  const media = (query) => win?.matchMedia?.(query)?.matches === true
  return {
    userAgent: nav.userAgent ?? '',
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    mobileHint: nav.userAgentData?.mobile === true,
    standalone: nav.standalone === true || media('(display-mode: standalone)'),
    coarsePointer: media('(pointer: coarse)'),
  }
}

// Celular, tablet e app instalado: redirect direto. No iPhone o popup é barrado (e era o fallback dele que
// quebrava); no app instalado, o popup abriria fora do app. Computador: popup, a página fica onde está.
export function googleSignInMethod({ userAgent, maxTouchPoints, mobileHint, standalone, coarsePointer }) {
  const mobileAgent = /iPhone|iPad|iPod|Android|Mobile/i.test(userAgent)
  // iPadOS se apresenta como Mac; só o toque denuncia.
  const iPadAsMac = /Macintosh/i.test(userAgent) && maxTouchPoints > 1
  return mobileHint || mobileAgent || iPadAsMac || standalone || coarsePointer ? 'redirect' : 'popup'
}

// ---------- erros ----------

// A pessoa fechou a janela do Google ou desistiu: sem mensagem.
const GAVE_UP = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled', 'auth/redirect-cancelled-by-user']
// Popup barrado ou sem suporte neste navegador: segue por redirect (no mesmo domínio, funciona).
const POPUP_FALLBACK = ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment']

export function canFallBackToRedirect(error) {
  return POPUP_FALLBACK.includes(error?.code)
}

// `email`: vale sugerir o link no e-mail como saída. Não vale sem rede (ele também não chega), em endereço fora
// da lista (o link volta para o mesmo endereço) nem quando a mensagem já diz a saída.
export const GOOGLE_LOST = { message: 'O login com o Google não terminou.', email: true }
export const GOOGLE_STUCK = { message: 'O Google não respondeu a tempo.', email: true }
const NO_EMAIL_HINT = [
  'auth/network-request-failed',
  'auth/unauthorized-domain',
  'auth/operation-not-allowed',
  'auth/user-disabled',
  'auth/account-exists-with-different-credential',
]

// Erro do login do Google como a tela mostra. `null`: a pessoa só desistiu.
export function googleError(error) {
  if (GAVE_UP.includes(error?.code)) return null
  // O navegador perdeu a ida ao Google no meio do caminho (o caso do Safari com o login em outro domínio).
  if (/missing initial state/i.test(String(error?.message ?? '')) || error?.code === 'auth/no-auth-event') return GOOGLE_LOST
  return { message: errorMessage(error), email: !NO_EMAIL_HINT.includes(error?.code) }
}

// ---------- ida ao Google por redirect ----------

// Marcador na sessionStorage (sobrevive à ida e volta na mesma aba): na volta, a tela de entrada mostra
// "Entrando..." em vez do botão parado e sabe dizer "não terminou" se o resultado vier vazio.
const REDIRECT_KEY = `${STORAGE_PREFIX}googleRedirect`
export const REDIRECT_TTL_MS = 10 * 60 * 1000

export function markGoogleRedirect(storage, now) {
  try {
    storage?.setItem(REDIRECT_KEY, String(now))
  } catch {
    // armazenamento bloqueado: o login segue, só sem o "Entrando..." na volta
  }
}

export function hasPendingGoogleRedirect(storage, now) {
  let at
  try {
    at = Number(storage?.getItem(REDIRECT_KEY))
  } catch {
    return false
  }
  return Number.isFinite(at) && at > 0 && now >= at && now - at < REDIRECT_TTL_MS
}

export function clearGoogleRedirect(storage) {
  try {
    storage?.removeItem(REDIRECT_KEY)
  } catch {
    // nada a limpar
  }
}

// Lê e apaga: o marcador vale para a primeira carga da página depois da ida ao Google, que é a volta. Assim
// uma visita qualquer à tela de entrada mais tarde (depois de sair, por exemplo) não acusa "não terminou".
export function consumeGoogleRedirect(storage, now) {
  const pending = hasPendingGoogleRedirect(storage, now)
  clearGoogleRedirect(storage)
  return pending
}

// ---------- botão do Google ----------

// idle → opening (janela do Google aberta, ou saindo para ele) → done (voltou com a conta: o app navega quando
// o login assenta). Volta do redirect: returning → done | error. Nada fica girando para sempre: cada espera tem
// teto (`stuck`), e voltar para a aba destrava o popup esquecido (`resume`). `attempt` separa as respostas
// atrasadas de uma tentativa velha; `since` separa os tetos armados para outra espera.
export const GOOGLE_WAIT_MS = { redirect: 20_000, popup: 90_000, returning: 30_000, done: 15_000 }
const RESUME_MIN_MS = 1000

export function googleInitial(returning, now) {
  return { phase: returning ? 'returning' : 'idle', method: null, attempt: 0, since: now, error: null }
}

export function googleBusy(state) {
  return state.phase === 'opening' || state.phase === 'returning' || state.phase === 'done'
}

export function googleWaitLimit(state) {
  if (state.phase === 'opening') return state.method === 'redirect' ? GOOGLE_WAIT_MS.redirect : GOOGLE_WAIT_MS.popup
  if (state.phase === 'returning') return GOOGLE_WAIT_MS.returning
  if (state.phase === 'done') return GOOGLE_WAIT_MS.done
  return null
}

const settle = (state, error = null) => ({ ...state, phase: error ? 'error' : 'idle', error })

export function googleReducer(state, event) {
  switch (event.type) {
    case 'start':
      return { phase: 'opening', method: event.method, attempt: event.attempt, since: event.now, error: null }
    case 'redirect':
      return state.phase === 'opening' && event.attempt === state.attempt ? { ...state, method: 'redirect', since: event.now } : state
    case 'signed-in':
      return { ...state, phase: 'done', since: event.now, error: null }
    case 'cancelled':
      return event.attempt === state.attempt && state.phase !== 'done' ? settle(state) : state
    case 'failed':
      return event.attempt === state.attempt && state.phase !== 'done' ? settle(state, event.error) : state
    case 'stuck':
      if (!googleBusy(state) || event.since !== state.since) return state
      if (state.phase === 'returning') return settle(state, GOOGLE_LOST)
      if (state.phase === 'opening' && state.method === 'redirect') return settle(state, GOOGLE_STUCK)
      return settle(state)
    case 'resume':
      if (state.phase !== 'opening') return state
      return event.force || event.now - state.since >= RESUME_MIN_MS ? settle(state) : state
    default:
      return state
  }
}
