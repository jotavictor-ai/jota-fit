import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, UsersRound } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { CtaBar } from '@/components/CtaBar'
import { ErrorLine } from '@/components/Feedback'
import { Spinner, StatusScreen } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { isValidToken, toMillis } from '@/lib/invite-model'
import { clubInviteState } from '@/lib/turma/model'
import { joinClubByInvite } from '@/lib/turma/service'
import { dayMonth } from '@/lib/utils'
import { turmaKeys, useClubInvite } from './queries'
import { RankSwitch } from './TurmaControls'

function deadEndCopy(state, invite) {
  const owner = invite?.ownerName || 'o personal'
  switch (state) {
    case 'member':
      return {
        title: `Você já está em ${invite.clubName}`,
        text: 'Não precisa aceitar de novo. Abra a turma para ver o ranking e os desafios.',
        to: `/comunidade/turma/${invite.clubId}`,
        cta: 'Abrir turma',
      }
    case 'revoked':
      return {
        title: 'Esse convite foi cancelado',
        text: `${owner} cancelou este link. Peça um link novo se quiser entrar na turma.`,
        to: '/comunidade/turma',
        cta: 'Ir para Turma',
      }
    case 'expired':
      return {
        title: 'Esse convite expirou',
        text: `Convites de turma valem 30 dias. Peça um link novo para ${owner}.`,
        to: '/comunidade/turma',
        cta: 'Ir para Turma',
      }
    default:
      return {
        title: 'Convite não encontrado',
        text: 'Confira se o link chegou inteiro ou peça um novo para o seu personal.',
        to: '/comunidade/turma',
        cta: 'Ir para Turma',
      }
  }
}

export function JoinClubPage() {
  const { token } = useParams()
  const { user, profile } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [showInRanking, setShowInRanking] = useState(false)
  const [error, setError] = useState(null)
  const [now] = useState(() => Date.now())

  const validToken = isValidToken(token)
  const query = useClubInvite(token, user.uid, validToken)

  const mutation = useMutation({
    mutationFn: () =>
      joinClubByInvite({
        invite: query.data.invite,
        uid: user.uid,
        profile,
        showInRanking,
      }),
    onSuccess: () => {
      const club = query.data.invite
      queryClient.invalidateQueries({ queryKey: turmaKeys.memberships(user.uid) })
      queryClient.invalidateQueries({ queryKey: turmaKeys.club(club.clubId) })
      queryClient.invalidateQueries({ queryKey: turmaKeys.members(club.clubId) })
      navigate(`/comunidade/turma/${club.clubId}`, {
        replace: true,
        state: {
          flash: showInRanking
            ? `Você entrou em ${club.clubName} e já aparece no ranking.`
            : `Você entrou em ${club.clubName}. Só você vê seus dias de treino.`,
        },
      })
    },
    onError: async (err) => {
      setError(errorMessage(err))
      await query.refetch()
    },
  })

  if (validToken && query.isPending) return <StatusScreen loading title="Abrindo convite da turma" />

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

  const { invite, isMember } = query.data ?? { invite: null, isMember: false }
  const state = validToken ? clubInviteState(invite, { isMember, now }) : 'missing'

  if (state !== 'open') {
    const info = deadEndCopy(state, invite)
    return (
      <>
        <BackLink to="/comunidade/turma">Turma</BackLink>
        <section className="jf-rise mt-6 max-w-[30rem]">
          <h1 className="jf-display text-[2.5rem] leading-[0.95] sm:text-[2.75rem]">{info.title}</h1>
          <p className="mt-3 text-[16px] leading-relaxed text-muted-foreground">{info.text}</p>
        </section>
        <CtaBar>
          <Button asChild size="lg" className="w-full">
            <Link to={info.to} replace>
              {info.cta}
            </Link>
          </Button>
        </CtaBar>
      </>
    )
  }

  const validUntil = dayMonth(toMillis(invite.expiresAt))

  return (
    <>
      <BackLink to="/comunidade/turma">Turma</BackLink>

      <section className="jf-rise mt-5 space-y-6">
        <div className="flex items-start gap-3.5">
          <span className="mt-1 grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/[0.14] text-primary">
            <UsersRound className="size-6" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="jf-display text-[2.5rem] leading-[0.95] sm:text-[2.75rem]">{invite.clubName}</h1>
            <p className="mt-2 text-[15px] text-muted-foreground">
              Convite de <span className="font-medium text-foreground">{invite.ownerName}</span>
              {validUntil ? ` · válido até ${validUntil}` : ''}
            </p>
          </div>
        </div>

        <p className="max-w-[54ch] text-[15px] leading-relaxed text-secondary-foreground">
          Ao entrar, os membros da turma veem seu nome e sua foto. Seus treinos, cargas, peso e alimentação continuam
          privados. Você pode sair quando quiser.
        </p>

        <div className="jf-surface rounded-3xl p-5">
          <RankSwitch
            checked={showInRanking}
            onChange={setShowInRanking}
            disabled={mutation.isPending}
            label="Aparecer no ranking de dias"
            description="Desligado por padrão. Se ativar, a turma vê quantos dias você treinou na semana e no mês. Dá para mudar depois."
          />
        </div>

        <ErrorLine>{error}</ErrorLine>
      </section>

      <CtaBar>
        <div className="space-y-2">
          <Button size="lg" className="w-full" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? <Spinner className="size-5 text-primary-foreground" /> : <Check />}
            Entrar na turma
          </Button>
          <Button asChild variant="ghost" className="w-full" disabled={mutation.isPending}>
            <Link to="/comunidade/turma" replace>
              Agora não
            </Link>
          </Button>
        </div>
      </CtaBar>
    </>
  )
}
