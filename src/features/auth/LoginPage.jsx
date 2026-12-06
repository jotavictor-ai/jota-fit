import { useState } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'
import { Mail, MailCheck } from 'lucide-react'
import { BrandMark, Monogram } from '@/components/BrandMark'
import { ErrorLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/errors'
import { safeNext } from '@/lib/invite-model'
import { useAuth } from './AuthProvider'
import { retryCacheClear, sendEmailLink } from './actions'
import { useGoogleSignIn } from './useGoogleSignIn'

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="fill-current">
      <path d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.57-2.47C16.68 3.7 14.54 2.76 12 2.76 6.9 2.76 2.76 6.9 2.76 12S6.9 21.24 12 21.24c5.33 0 8.86-3.74 8.86-9.02 0-.6-.07-1.06-.15-1.52Z" />
    </svg>
  )
}

// Texto do botão do Google em cada fase (src/lib/auth-flow.js).
const GOOGLE_LABEL = {
  idle: 'Entrar com Google',
  opening: 'Abrindo o Google…',
  returning: 'Entrando…',
  done: 'Entrando…',
  error: 'Tentar de novo',
}

// `next` (prop) é usado quando o login aparece dentro de outra tela pública, como o convite.
export function LoginPage({ next: nextProp }) {
  const { status } = useAuth()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const cleanupPending = searchParams.get('limpeza') === 'pendente'
  // ?next= sobrevive ao redirect do Google (ele volta para esta mesma URL); state.from vem do RequireAuth.
  const next = safeNext(nextProp) ?? safeNext(searchParams.get('next')) ?? safeNext(location.state?.from)
  const fromInvite = next?.startsWith('/convite/') ?? false
  const google = useGoogleSignIn()
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const [clearing, setClearing] = useState(false)
  const [clearError, setClearError] = useState(null)

  if (status === 'signedIn') {
    return <Navigate to={next ?? '/'} replace />
  }

  async function handleEmail(event) {
    event.preventDefault()
    const value = email.trim().toLowerCase()
    setError(null)
    if (!value) {
      setError('Digite seu e-mail.')
      return
    }
    setSending(true)
    try {
      await sendEmailLink(value, next)
      setSentTo(value)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  async function handleCacheClear() {
    setClearing(true)
    setClearError(null)
    try {
      await retryCacheClear()
    } catch (err) {
      setClearError(err?.code === 'failed-precondition' ? 'Outra aba ainda está usando os dados. Feche as outras abas do Jota Fit e tente de novo.' : errorMessage(err))
    } finally {
      setClearing(false)
    }
  }

  // Indo para o Google, o e-mail espera; voltando dele ("Entrando..."), o e-mail continua à mão.
  const emailLocked = sending || google.phase === 'opening'

  return (
    <main className="jf-entry mx-auto grid min-h-dvh max-w-[1100px] items-center px-5 py-7 sm:px-10 md:grid-cols-[1.2fr_1fr] md:gap-14">
      <section className="jf-entry-cover jf-onboard-in relative isolate flex flex-col justify-between overflow-hidden rounded-3xl p-6 md:p-10">
        <Monogram className="jf-entry-stamp pointer-events-none absolute -z-10" />
        <BrandMark />
        <div className="mt-12 md:mt-28">
          <h1 className="jf-display text-[clamp(2.75rem,10vw,4rem)] leading-[0.98]">
            {fromInvite ? (
              'Você recebeu um convite para treinar no Jota Fit.'
            ) : (
              <>Por que só parecer forte, <span className="block text-primary">se você pode ser?</span></>
            )}
          </h1>
          <p className="mt-4 max-w-[28ch] text-base leading-snug text-secondary-foreground md:text-lg">
            {fromInvite
              ? 'Entre para ver quem te convidou e aceitar. Depois do login, você volta direto para o convite.'
              : 'Treino, calistenia, dieta e evolução num app só.'}
          </p>
        </div>
      </section>

      <div className="jf-onboard-in mx-auto w-full max-w-[400px] space-y-4 pt-6 md:py-0">
        {cleanupPending && (
          <div role="alert" className="jf-surface rounded-2xl p-4">
            <p className="font-semibold">Os dados deste aparelho ainda não foram apagados.</p>
            <p className="mt-1 text-sm text-muted-foreground">Feche outras abas do Jota Fit neste aparelho e tente apagar de novo.</p>
            <Button variant="secondary" className="mt-3" onClick={handleCacheClear} disabled={clearing}>
              {clearing && <Spinner className="size-4" />}
              Tentar apagar de novo
            </Button>
            {clearError && <div className="mt-2"><ErrorLine>{clearError}</ErrorLine></div>}
          </div>
        )}
        <div className="space-y-3">
          <Button size="lg" className="w-full" onClick={google.start} disabled={google.busy || sending}>
            {google.busy ? <Spinner className="size-5 text-primary-foreground" /> : <GoogleGlyph />}
            {GOOGLE_LABEL[google.phase]}
          </Button>
          <p className="sr-only" role="status">
            {google.busy ? GOOGLE_LABEL[google.phase] : ''}
          </p>
          {google.error && (
            <ErrorLine>
              {google.error.message}
              {google.error.email && ' Se preferir, entre pelo link no e-mail.'}
            </ErrorLine>
          )}
        </div>

        <div className="flex items-center gap-3 text-sm text-muted-foreground" aria-hidden="true">
          <span className="h-px flex-1 bg-border" />
          ou
          <span className="h-px flex-1 bg-border" />
        </div>

        {sentTo ? (
          <div className="jf-surface rounded-2xl p-5" role="status">
            <MailCheck className="size-6 text-accent" strokeWidth={1.75} aria-hidden="true" />
            <p className="mt-3 font-semibold [overflow-wrap:anywhere]">Link enviado para {sentTo}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Abra o e-mail neste aparelho e toque no link. Não chegou em 1 minuto? Olhe no spam.
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2 mt-3"
              onClick={() => {
                setSentTo(null)
                setError(null)
              }}
            >
              Usar outro e-mail
            </Button>
          </div>
        ) : (
          <form onSubmit={handleEmail} className="space-y-3" noValidate>
            <label htmlFor="email" className="block text-sm font-medium text-secondary-foreground">
              E-mail
            </label>
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="voce@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={emailLocked}
            />
            <Button type="submit" variant="secondary" className="w-full" disabled={emailLocked}>
              {sending ? <Spinner className="size-[18px]" /> : <Mail />}
              Receber link no e-mail
            </Button>
          </form>
        )}

        <ErrorLine>{error}</ErrorLine>

        <p className="text-center text-sm text-muted-foreground">Sem senha. Na primeira vez, sua conta é criada.</p>
      </div>
    </main>
  )
}
