import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Plus, UsersRound } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Notice } from '@/components/Notice'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { CommunityHeader } from '@/features/community/CommunityTabs'
import { errorMessage } from '@/lib/errors'
import { LIMITES, useAcesso } from '@/lib/plano/acesso'
import { toMillis } from '@/lib/invite-model'
import { CLUB_NAME_MAX, validateClubName } from '@/lib/turma/model'
import { createClub } from '@/lib/turma/service'
import { dayMonth, plural } from '@/lib/utils'
import { turmaKeys, useMyMemberships } from './queries'
import { PlanLimitBanner, RankSwitch } from './TurmaControls'

function CreateClubSheet({ open, onClose, user, profile }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [showInRanking, setShowInRanking] = useState(false)
  const [error, setError] = useState(null)

  const mutation = useMutation({
    mutationFn: () =>
      createClub({
        ownerUid: user.uid,
        ownerName: profile.name,
        ownerPhotoURL: profile.photoURL ?? null,
        name,
        showInRanking,
      }),
    onSuccess: (club) => {
      queryClient.invalidateQueries({ queryKey: turmaKeys.memberships(user.uid) })
      setName('')
      setShowInRanking(false)
      setError(null)
      onClose()
      navigate(`/comunidade/turma/${club.id}`, {
        state: { flash: `Turma "${club.name}" criada. Agora gere o link para chamar a galera.` },
      })
    },
    onError: (err) => setError(errorMessage(err)),
  })

  function handleSubmit(event) {
    event.preventDefault()
    const problem = validateClubName(name)
    setError(problem)
    if (!problem) mutation.mutate()
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!mutation.isPending) {
          setError(null)
          onClose()
        }
      }}
      title="Nova turma"
      subtitle="Seus alunos entram pelo link de convite e escolhem se aparecem no ranking."
      footer={
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" form="create-club-form" className="flex-1" disabled={mutation.isPending}>
            {mutation.isPending ? <Spinner className="size-[18px] text-primary-foreground" /> : <Plus />}
            Criar turma
          </Button>
        </div>
      }
    >
      <form id="create-club-form" onSubmit={handleSubmit} noValidate className="space-y-5 pt-2">
        <div>
          <label htmlFor="club-name-input" className="block text-sm font-medium text-secondary-foreground">
            Nome da turma
          </label>
          <Input
            id="club-name-input"
            autoFocus
            maxLength={CLUB_NAME_MAX}
            placeholder="Ex.: Turma das 7h"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'create-club-error' : undefined}
            disabled={mutation.isPending}
            className="mt-2"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">De 2 a 40 caracteres. Você pode renomear depois.</p>
        </div>

        <RankSwitch
          checked={showInRanking}
          onChange={setShowInRanking}
          disabled={mutation.isPending}
          label="Aparecer no ranking de dias"
          description="Opcional. Se ativar, seus dias de treino entram junto com os da turma."
          className="border-t border-border/70 pt-4"
        />

        <ErrorLine id="create-club-error">{error}</ErrorLine>
      </form>
    </Sheet>
  )
}

function ClubRow({ item }) {
  const since = dayMonth(toMillis(item.joinedAt))
  const isOwner = item.role === 'dono'
  return (
    <li>
      <Link
        to={`/comunidade/turma/${item.clubId}`}
        className="jf-surface jf-press flex min-h-[4.75rem] items-center gap-3.5 rounded-3xl px-5 py-4 hover:bg-card-raised focus-visible:outline-offset-2"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/[0.12] text-primary">
          <UsersRound className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[17px] font-semibold leading-snug">{item.clubName}</span>
            {isOwner && (
              <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-primary/[0.14] px-2 text-[11px] font-semibold text-primary">
                Dono
              </span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
            {isOwner ? 'Você gerencia esta turma' : since ? `Na turma desde ${since}` : 'Membro da turma'}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  )
}

export function TurmaPage() {
  const { user, profile, role } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const memberships = useMyMemberships(user.uid)
  const acessoVarias = useAcesso('turma-varias')
  const [createOpen, setCreateOpen] = useState(false)
  const [flash, setFlash] = useState(() => location.state?.flash ?? null)

  useEffect(() => {
    if (location.state?.flash) navigate('.', { replace: true, state: null })
  }, [location.state, navigate])

  const items = memberships.data ?? []
  const isPersonal = role === 'personal'
  const ownedCount = items.filter((item) => item.role === 'dono').length
  const canCreateAnother =
    isPersonal && (ownedCount < LIMITES.turmasPorPersonalGratis || acessoVarias.permitido)
  const hitClubLimit =
    isPersonal && ownedCount >= LIMITES.turmasPorPersonalGratis && !acessoVarias.permitido

  const subtitle = items.length
    ? `${plural(items.length, 'turma ativa', 'turmas ativas')}. Ranking opcional e desafio de 7 dias.`
    : isPersonal
      ? 'Clube dos seus alunos com ranking opcional e desafio de 7 dias.'
      : 'Entre por um link do seu personal para acompanhar ranking e desafios.'

  return (
    <>
      <CommunityHeader subtitle={subtitle} />
      {flash && <Notice onClose={() => setFlash(null)}>{flash}</Notice>}

      {memberships.isPending ? (
        <LoadingLine>Carregando suas turmas</LoadingLine>
      ) : memberships.isError && !items.length ? (
        <ErrorBlock message={errorMessage(memberships.error)} onRetry={() => memberships.refetch()} />
      ) : items.length === 0 ? (
        isPersonal ? (
          <EmptyState
            title="Crie a turma dos seus alunos"
            art="programa"
            action={
              <Button size="lg" onClick={() => setCreateOpen(true)}>
                <Plus />
                Criar turma
              </Button>
            }
          >
            Gere um link de convite para a galera entrar. Todo mundo acompanha os dias de treino no ranking opcional e
            nos desafios de 7 dias.
          </EmptyState>
        ) : (
          <EmptyState
            title="Você ainda não está em uma turma"
            art="programa"
            action={
              <Button asChild variant="secondary">
                <Link to="/treino">Ir para o treino</Link>
              </Button>
            }
          >
            Peça o link de convite para o seu personal. Quando abrir o link, você decide se quer entrar e se aparece no
            ranking.
          </EmptyState>
        )
      ) : (
        <section aria-labelledby="minhas-turmas-titulo" className="space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="minhas-turmas-titulo" className="jf-display text-[1.75rem]">
              Suas turmas
            </h2>
            <span className="text-[13px] text-muted-foreground">{plural(items.length, 'turma', 'turmas')}</span>
          </div>

          {memberships.isError && (
            <ErrorBlock
              message={`Não foi possível atualizar. ${errorMessage(memberships.error)}`}
              onRetry={() => memberships.refetch()}
            />
          )}

          <ul className="space-y-3">
            {items.map((item) => (
              <ClubRow key={item.id} item={item} />
            ))}
          </ul>

          {canCreateAnother && (
            <div className="pt-2">
              <Button size="lg" variant={ownedCount === 0 ? 'default' : 'secondary'} className="w-full" onClick={() => setCreateOpen(true)}>
                <Plus />
                {ownedCount === 0 ? 'Criar sua turma' : 'Criar outra turma'}
              </Button>
            </div>
          )}

          {hitClubLimit && (
            <PlanLimitBanner
              className="mt-2"
              message={`O plano grátis inclui ${LIMITES.turmasPorPersonalGratis} turma. Para criar outras turmas, conheça o plano Equipe.`}
            />
          )}
        </section>
      )}

      {isPersonal && (
        <CreateClubSheet open={createOpen} onClose={() => setCreateOpen(false)} user={user} profile={profile} />
      )}
    </>
  )
}
