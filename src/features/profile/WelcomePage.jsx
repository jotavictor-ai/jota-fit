import { useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CircleAlert, UserRound } from 'lucide-react'
import { CtaBar } from '@/components/CtaBar'
import { BrandMark } from '@/components/BrandMark'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { safeNext } from '@/lib/invite-model'
import { saveName } from '@/lib/profile'
import { cleanName, validateName } from '@/lib/profile-model'

export function WelcomePage() {
  const { user, profile } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  // Quem chegou por um convite ou pelo Explorer volta para o destino depois de dizer o nome.
  const rawNext = safeNext(location.state?.from) ?? safeNext(searchParams.get('next'))
  const next = rawNext && !rawNext.startsWith('/bem-vindo') ? rawNext : '/'
  const [name, setName] = useState('')
  const [error, setError] = useState(null)

  const mutation = useMutation({
    mutationFn: (value) => saveName(user.uid, value),
    onSuccess: (_data, value) => {
      queryClient.setQueryData(['profile', user.uid], (old) => ({ ...old, name: cleanName(value) }))
      navigate(next, { replace: true })
    },
    onError: (err) => setError(errorMessage(err)),
  })

  if (profile?.name) return <Navigate to={next} replace />

  function handleSubmit(event) {
    event.preventDefault()
    const problem = validateName(name)
    setError(problem)
    if (!problem) mutation.mutate(name)
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col px-5 pb-28 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <BrandMark />
      <div className="jf-onboard-in mt-12">
        <UserRound aria-hidden="true" className="mb-4 size-8 text-primary" strokeWidth={1.5} />
        <h1 className="jf-display text-[2.75rem]">Como posso te chamar?</h1>
        <p className="mt-3 text-muted-foreground">
          {next.startsWith('/convite/') ? 'É o nome que seu personal vai ver.' : 'Pode ser seu primeiro nome ou apelido.'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-8 space-y-3" noValidate>
        <label htmlFor="name" className="block text-sm font-medium text-secondary-foreground">
          Nome
        </label>
        <Input
          id="name"
          placeholder="Seu nome"
          autoComplete="name"
          autoCapitalize="words"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'name-error' : undefined}
          disabled={mutation.isPending}
        />
        {error && (
          <p id="name-error" role="alert" className="flex items-start gap-2 text-sm text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
        <CtaBar>
          <Button type="submit" size="lg" className="mx-auto flex w-full max-w-[520px]" disabled={mutation.isPending}>
            {mutation.isPending ? <Spinner className="size-5 text-primary-foreground" /> : null}
            Continuar
            {!mutation.isPending && <ArrowRight />}
          </Button>
        </CtaBar>
      </form>
    </main>
  )
}
