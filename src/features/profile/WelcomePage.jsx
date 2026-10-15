import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CircleAlert } from 'lucide-react'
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
  // Quem chegou por um convite volta para ele depois de dizer o nome.
  const next = safeNext(location.state?.from) ?? '/'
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
    <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col px-6 pb-8 pt-[max(env(safe-area-inset-top),3.5rem)] sm:justify-center">
      <BrandMark />
      <h1 className="jf-display mt-12 text-[2.75rem] leading-[0.95]">Como você quer ser chamado?</h1>
      <p className="mt-3 text-muted-foreground">
        {next.startsWith('/convite/') ? 'É o nome que o seu personal vai ver.' : 'É como o app vai te chamar.'}
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-3" noValidate>
        <label htmlFor="name" className="block text-sm font-medium text-secondary-foreground">
          Nome
        </label>
        <Input
          id="name"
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
        <Button type="submit" size="lg" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? <Spinner className="size-5 text-primary-foreground" /> : null}
          Continuar
          {!mutation.isPending && <ArrowRight />}
        </Button>
      </form>
    </main>
  )
}
