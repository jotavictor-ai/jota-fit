import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { CircleAlert } from 'lucide-react'
import { BrandMark } from '@/components/BrandMark'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/errors'
import { safeNext } from '@/lib/invite-model'
import { completeEmailLink, isEmailLink, storedEmail } from './actions'

// Completa o login pelo link do e-mail. Sem e-mail guardado (outro aparelho), pede para confirmar.
export function EmailLinkPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next')) ?? '/'
  const loginHref = next !== '/' ? `/entrar?next=${encodeURIComponent(next)}` : '/entrar'
  const [validLink] = useState(() => isEmailLink())
  const [savedEmail] = useState(() => storedEmail())
  const [email, setEmail] = useState('')
  const [phase, setPhase] = useState(validLink && savedEmail ? 'working' : 'ask') // ask | working | error
  const [error, setError] = useState(null)
  const started = useRef(false)

  async function finish(address) {
    setPhase('working')
    setError(null)
    try {
      await completeEmailLink(address)
      navigate(next, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setPhase(err?.code === 'auth/invalid-email' ? 'ask' : 'error')
    }
  }

  useEffect(() => {
    if (!validLink || !savedEmail || started.current) return
    started.current = true // o link vale uma vez só: evita a segunda chamada do StrictMode
    finish(savedEmail)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleSubmit(event) {
    event.preventDefault()
    const value = email.trim().toLowerCase()
    if (!value) {
      setError('Digite o e-mail que recebeu o link.')
      return
    }
    finish(value)
  }

  let body
  if (!validLink) {
    body = (
      <>
        <h1 className="jf-display text-4xl">Esse link não abre o login</h1>
        <p className="mt-3 text-muted-foreground">Peça um link novo na tela de entrada.</p>
        <Button asChild className="mt-8 w-full">
          <Link to={loginHref} replace>
            Voltar para entrar
          </Link>
        </Button>
      </>
    )
  } else if (phase === 'working') {
    body = (
      <p className="flex items-center gap-3 text-lg" role="status">
        <Spinner />
        Entrando…
      </p>
    )
  } else if (phase === 'error') {
    body = (
      <>
        <h1 className="jf-display text-4xl">Não deu para entrar</h1>
        <p role="alert" className="mt-3 text-muted-foreground">
          {error}
        </p>
        <Button asChild className="mt-8 w-full">
          <Link to={loginHref} replace>
            Pedir link novo
          </Link>
        </Button>
      </>
    )
  } else {
    body = (
      <>
        <h1 className="jf-display text-4xl">Confirme seu e-mail</h1>
        <p className="mt-3 text-muted-foreground">
          O link foi aberto em outro aparelho ou navegador. Digite o e-mail que recebeu o link para entrar.
        </p>
        <form onSubmit={handleSubmit} className="mt-8 space-y-3" noValidate>
          <label htmlFor="confirm-email" className="block text-sm font-medium text-secondary-foreground">
            E-mail
          </label>
          <Input
            id="confirm-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'confirm-error' : undefined}
          />
          {error && (
            <p id="confirm-error" role="alert" className="flex items-start gap-2 text-sm text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}
          <Button type="submit" className="w-full">
            Entrar
          </Button>
        </form>
      </>
    )
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col px-6 pb-8 pt-[max(env(safe-area-inset-top),3.5rem)] sm:justify-center">
      <BrandMark />
      <div className="mt-12">{body}</div>
    </main>
  )
}
