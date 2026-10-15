import { useEffect, useReducer } from 'react'
import {
  GOOGLE_LOST,
  clearGoogleRedirect,
  googleBusy,
  googleError,
  googleInitial,
  googleReducer,
  googleSignInMethod,
  googleWaitLimit,
  readDevice,
} from '@/lib/auth-flow'
import { googleRedirectOutcome, returnedFromGoogle, signInWithGoogle } from './actions'

// Respiro ao voltar para a aba: o popup que acabou de fechar com a conta ainda troca o token (~1 s).
const RESUME_GRACE_MS = 1500

// Botão "Entrar com Google": fase, teto de espera e volta à aba (regras em src/lib/auth-flow.js).
export function useGoogleSignIn() {
  const [state, dispatch] = useReducer(googleReducer, returnedFromGoogle, (returning) => googleInitial(returning, Date.now()))

  // Resultado do redirect (uma vez por carregamento). Com conta: "Entrando..." até o app navegar. Vazio depois
  // de ir ao Google: "não terminou". Erro: em PT-BR. Sem ter ido ao Google, só um erro perdido aparece.
  useEffect(() => {
    let alive = true
    const send = (event) => {
      if (alive) dispatch(event)
    }
    googleRedirectOutcome().then(
      (result) => {
        if (result) send({ type: 'signed-in', now: Date.now() })
        else if (returnedFromGoogle) send({ type: 'failed', attempt: 0, error: GOOGLE_LOST })
      },
      (error) => {
        const view = googleError(error)
        send(view ? { type: 'failed', attempt: 0, error: view } : { type: 'cancelled', attempt: 0 })
      },
    )
    return () => {
      alive = false
    }
  }, [])

  // Teto de cada espera: o botão nunca fica girando para sempre. Se a saída para o Google travou, o marcador
  // sai junto (uma volta tardia só perde o "Entrando...").
  const limit = googleWaitLimit(state)
  const since = state.since
  useEffect(() => {
    if (limit == null) return undefined
    const timer = setTimeout(() => {
      clearGoogleRedirect(globalThis.sessionStorage)
      dispatch({ type: 'stuck', since })
    }, limit)
    return () => clearTimeout(timer)
  }, [limit, since])

  // Voltar para a aba destrava o popup esquecido; voltar pelo histórico (a página guardada pelo navegador)
  // destrava na hora, porque a ida ao Google não terminou nesta página.
  useEffect(() => {
    let timer = null
    const resumeSoon = () => {
      if (document.visibilityState !== 'visible') return
      clearTimeout(timer)
      timer = setTimeout(() => dispatch({ type: 'resume', now: Date.now() }), RESUME_GRACE_MS)
    }
    const onPageShow = (event) => {
      if (!event.persisted) return
      clearGoogleRedirect(globalThis.sessionStorage)
      dispatch({ type: 'resume', now: Date.now(), force: true })
    }
    document.addEventListener('visibilitychange', resumeSoon)
    window.addEventListener('focus', resumeSoon)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resumeSoon)
      window.removeEventListener('focus', resumeSoon)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  // Chamado direto no toque: o popup do computador precisa abrir no mesmo gesto.
  function start() {
    if (googleBusy(state)) return
    if (globalThis.navigator?.onLine === false) {
      dispatch({ type: 'failed', attempt: state.attempt, error: googleError({ code: 'auth/network-request-failed' }) })
      return
    }
    const attempt = state.attempt + 1
    const method = googleSignInMethod(readDevice())
    dispatch({ type: 'start', method, attempt, now: Date.now() })
    signInWithGoogle(method, { onRedirect: () => dispatch({ type: 'redirect', attempt, now: Date.now() }) }).then(
      (credential) => {
        if (credential) dispatch({ type: 'signed-in', now: Date.now() })
      },
      (error) => {
        const view = googleError(error)
        dispatch(view ? { type: 'failed', attempt, error: view } : { type: 'cancelled', attempt })
      },
    )
  }

  return { phase: state.phase, error: state.error, busy: googleBusy(state), start }
}
