import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { BrandMark } from '@/components/BrandMark'
import { ErrorLine } from '@/components/Feedback'
import { Spinner, StatusScreen } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { returnedFromGoogle } from '@/features/auth/actions'
import { LoginPage } from '@/features/auth/LoginPage'
import { intakeQuery } from '@/features/intake/queries'
import { keys } from '@/features/students/queries'
import { acceptInvite, loadInvite } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
import { inviteState, isValidToken, toMillis } from '@/lib/invite-model'
import { dayMonth, firstName } from '@/lib/utils'

function Frame({ children }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col px-6 pb-8 pt-[max(env(safe-area-inset-top),3.5rem)] sm:justify-center">
      <BrandMark />
      <div className="jf-rise mt-12 flex flex-1 flex-col sm:flex-none">{children}</div>
    </main>
  )
}

function Actions({ children }) {
  return <div className="mt-auto space-y-3 pt-10 sm:mt-10">{children}</div>
}

function GoHome({ label = 'Ir para Hoje' }) {
  return (
    <Button asChild size="lg" className="w-full">
      <Link to="/" replace>
        {label}
      </Link>
    </Button>
  )
}

// Telas sem aceite: o título diz o que houve, o texto diz o que fazer.
function deadEnd(state, personalName, link) {
  const name = personalName || 'o seu personal'
  switch (state) {
    case 'own':
      return {
        title: 'Esse convite é seu',
        text: 'Mande o link para o aluno. Você não pode aceitar o próprio convite.',
        action: (
          <Button asChild size="lg" className="w-full">
            <Link to="/alunos" replace>
              Ver alunos
            </Link>
          </Button>
        ),
      }
    case 'linked':
      return {
        title: `Você já treina com ${firstName(personalName) || name}`,
        text:
          link?.status === 'paused'
            ? 'O acompanhamento está pausado pelo personal. Quando ele retomar, tudo volta como estava.'
            : 'Não precisa aceitar de novo. Seu personal já vê seus treinos e sua alimentação.',
        action: <GoHome />,
      }
    case 'expired':
      return {
        title: 'Esse convite expirou',
        text: `Convites valem 7 dias. Peça um link novo para ${name}.`,
        action: <GoHome />,
      }
    case 'revoked':
      return {
        title: 'Esse convite foi cancelado',
        text: `${personalName || 'O personal'} cancelou este link. Se foi engano, peça um novo.`,
        action: <GoHome />,
      }
    case 'used':
      return {
        title: 'Esse convite já foi usado',
        text: `Cada link vale para uma pessoa só. Peça um link novo para ${name}.`,
        action: <GoHome />,
      }
    default:
      return {
        title: 'Convite não encontrado',
        text: 'Confira se o link chegou inteiro ou peça um novo para o seu personal.',
        action: <GoHome />,
      }
  }
}

function SignedInInvite({ token }) {
  const { user, profile } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [error, setError] = useState(null)
  const [now] = useState(() => Date.now())
  const validToken = isValidToken(token)

  const query = useQuery({
    queryKey: ['invite', token, user.uid],
    queryFn: () => loadInvite(token, user.uid),
    enabled: validToken,
    staleTime: 0,
  })

  const mutation = useMutation({
    mutationFn: () => acceptInvite({ invite: query.data.invite, uid: user.uid, profile }),
    onSuccess: async () => {
      const name = query.data.invite.personalName
      const flash = `Pronto. Agora você treina com ${name}.`
      queryClient.invalidateQueries({ queryKey: keys.coaches(user.uid) })
      // Sem ficha: a conversa da ficha logo em seguida (o personal vê antes de montar o programa). Sem saber
      // (sem rede e sem cópia), vai para o Hoje: o card de completar aparece quando der para ler.
      const intake = await queryClient.fetchQuery(intakeQuery(queryClient, user.uid)).catch(() => undefined)
      if (intake === null) navigate('/ficha', { replace: true, state: { from: '/', flash, coach: firstName(name) } })
      else navigate('/', { replace: true, state: { flash } })
    },
    onError: async (err) => {
      // Pode ter mudado no meio do caminho (revogado, usado, expirado): mostra o estado novo.
      setError(errorMessage(err))
      await query.refetch()
    },
  })

  if (validToken && query.isPending) return <StatusScreen loading title="Abrindo convite" />

  if (query.isError) {
    return (
      <StatusScreen
        title="Não deu para abrir o convite"
        message={errorMessage(query.error)}
        action="Tentar de novo"
        onAction={() => query.refetch()}
      />
    )
  }

  const { invite, link } = query.data ?? { invite: null, link: null }
  const state = validToken ? inviteState(invite, { uid: user.uid, link, now }) : 'missing'

  if (state !== 'open') {
    const { title, text, action } = deadEnd(state, invite?.personalName, link)
    return (
      <Frame>
        <h1 className="jf-display text-[2.75rem] leading-[0.95]">{title}</h1>
        <p className="mt-3 text-muted-foreground">{text}</p>
        <Actions>{action}</Actions>
      </Frame>
    )
  }

  const coach = firstName(invite.personalName)

  return (
    <Frame>
      <h1 className="jf-display text-[2.75rem] leading-[0.95]">{invite.personalName} te convidou para treinar no Jota Fit</h1>
      <p className="mt-4 text-[17px] text-muted-foreground">
        Aceitando, {coach} passa a ver seus treinos e sua alimentação e monta o seu programa. Você pode sair quando
        quiser, no seu perfil.
      </p>
      <p className="mt-3 text-sm text-muted-foreground">Convite válido até {dayMonth(toMillis(invite.expiresAt))}.</p>
      <Actions>
        <ErrorLine>{error}</ErrorLine>
        <Button size="lg" className="w-full" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
          {mutation.isPending ? <Spinner className="size-5 text-primary-foreground" /> : <Check />}
          Aceitar convite
        </Button>
        <Button asChild variant="ghost" className="w-full">
          <Link to="/" replace>
            Agora não
          </Link>
        </Button>
      </Actions>
    </Frame>
  )
}

// Pública: deslogado vê a marca, o convite e o login; depois do login volta para cá.
export function InvitePage() {
  const { token } = useParams()
  const { status, profile, profileStatus, profileError, refetchProfile } = useAuth()
  const here = `/convite/${token}`

  // Voltando do Google (o login do convite volta para cá), enquanto o SDK ainda está entrando.
  if (status === 'loading') return <StatusScreen loading title={returnedFromGoogle ? 'Entrando com o Google' : undefined} />
  if (status === 'signedOut') return <LoginPage next={here} />
  if (profileStatus === 'error') {
    return (
      <StatusScreen
        title="Não deu para abrir seu perfil"
        message={errorMessage(profileError)}
        action="Tentar de novo"
        onAction={() => refetchProfile()}
      />
    )
  }
  if (!profile) return <StatusScreen loading title="Abrindo seu perfil" />
  // O nome vai no vínculo (é o que o personal vê na lista): primeiro o nome, depois o convite.
  if (!profile.name) return <Navigate to="/bem-vindo" replace state={{ from: here }} />

  return <SignedInInvite token={token} />
}
