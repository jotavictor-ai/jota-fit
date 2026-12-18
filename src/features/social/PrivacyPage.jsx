import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { Check, LogOut, ShieldOff, UserMinus, X } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { BackLink } from '@/components/BackLink'
import { ConfirmAction } from '@/components/ConfirmAction'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Notice } from '@/components/Notice'
import { PageHeader } from '@/components/PageHeader'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { toMillis } from '@/lib/invite-model'
import {
  acceptFollowRequest,
  deleteFollow,
  leaveSocialFeed,
  unblockUser,
  updateSocialProfile,
} from '@/lib/social/service'
import { dayMonth, firstName, plural } from '@/lib/utils'
import { PrivacyChoiceGroup } from './FeedOptIn'
import {
  useBlockedUsers,
  useFollowers,
  useInvalidateSocial,
  useMySocialProfile,
  usePendingRequests,
} from './queries'

function PendingRequestRow({ item, onAccept, onDecline, busyId }) {
  const busy = busyId === item.id
  const since = dayMonth(toMillis(item.createdAt))
  return (
    <li className="px-5 py-4">
      <div className="flex items-center gap-3">
        <Link to={`/comunidade/pessoa/${item.follower}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl">
          <Avatar name={item.followerName} photoURL={item.followerPhotoURL} className="size-11" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-foreground">{item.followerName}</span>
            {since && <span className="block text-xs text-muted-foreground">Pediu em {since}</span>}
          </span>
        </Link>
      </div>
      <div className="mt-3 flex gap-2">
        <Button size="sm" className="flex-1" disabled={busy} onClick={() => onAccept(item)}>
          {busy ? <Spinner className="size-4 text-primary-foreground" /> : <Check />}
          Aceitar
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => onDecline(item)}>
          <X />
          Recusar
        </Button>
      </div>
    </li>
  )
}

function FollowerRow({ item, onRemove, busyId }) {
  const busy = busyId === item.id
  const first = firstName(item.followerName) || 'esta pessoa'
  return (
    <li className="px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <Link to={`/comunidade/pessoa/${item.follower}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl">
          <Avatar name={item.followerName} photoURL={item.followerPhotoURL} className="size-10" />
          <span className="min-w-0 truncate font-semibold text-foreground">{item.followerName}</span>
        </Link>
      </div>
      <ConfirmAction
        size="sm"
        className="mt-3 w-full"
        panelClassName="mt-3"
        icon={UserMinus}
        label="Remover seguidor"
        message={`Remover ${first}? Se o seu perfil estiver fechado, ${first} deixa de ver seus treinos.`}
        confirmLabel="Remover"
        pending={busy}
        onConfirm={() => onRemove(item)}
      />
    </li>
  )
}

function BlockedRow({ item, onUnblock, busyUid }) {
  const busy = busyUid === item.uid
  const since = dayMonth(toMillis(item.at))
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={item.name} photoURL={item.photoURL} className="size-10" />
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{item.name}</p>
          {since && <p className="text-xs text-muted-foreground">Bloqueado em {since}</p>}
        </div>
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="w-full sm:w-auto"
        disabled={busy}
        onClick={() => onUnblock(item)}
      >
        {busy ? <Spinner className="size-4" /> : <ShieldOff />}
        Desbloquear
      </Button>
    </li>
  )
}

export function PrivacyPage() {
  const { user } = useAuth()
  const uid = user.uid
  const location = useLocation()
  const navigate = useNavigate()
  const invalidate = useInvalidateSocial()

  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const backTo = typeof location.state?.from === 'string' && location.state.from.startsWith('/')
    ? location.state.from
    : '/comunidade/feed'
  const backLabel = backTo === '/perfil' ? 'Perfil' : 'Feed'

  const myProfileQuery = useMySocialProfile(uid)
  const myProfile = myProfileQuery.data ?? null
  const inFeed = Boolean(myProfile)

  const pendingQuery = usePendingRequests(uid, inFeed)
  const followersQuery = useFollowers(uid, inFeed)
  const blockedQuery = useBlockedUsers(uid, true)

  const privacyMutation = useMutation({
    mutationFn: (nextPrivate) =>
      updateSocialProfile(uid, {
        name: myProfile.name,
        photoURL: myProfile.photoURL ?? null,
        isPrivate: nextPrivate,
      }),
    onSuccess: (updated) => {
      setActionError(null)
      invalidate(uid)
      setNotice(updated.private ? 'Perfil agora está fechado.' : 'Perfil agora está aberto.')
    },
    onError: (err) => setActionError(errorMessage(err)),
  })

  const leaveMutation = useMutation({
    mutationFn: () => leaveSocialFeed(uid),
    onSuccess: () => {
      invalidate(uid)
      navigate('/comunidade/feed', { replace: true })
    },
    onError: (err) => setActionError(errorMessage(err)),
  })

  async function handleAccept(item) {
    setBusyId(item.id)
    setActionError(null)
    try {
      await acceptFollowRequest(uid, item.follower)
      invalidate(uid)
      setNotice(`${firstName(item.followerName)} agora segue você.`)
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  async function handleDecline(item) {
    setBusyId(item.id)
    setActionError(null)
    try {
      await deleteFollow(item.follower, uid)
      invalidate(uid)
      setNotice('Pedido recusado.')
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  async function handleRemoveFollower(item) {
    setBusyId(item.id)
    setActionError(null)
    try {
      await deleteFollow(item.follower, uid)
      invalidate(uid)
      setNotice(`Você removeu ${firstName(item.followerName)} dos seus seguidores.`)
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  async function handleUnblock(item) {
    setBusyId(item.uid)
    setActionError(null)
    try {
      await unblockUser(uid, item.uid)
      invalidate(uid)
      const name = firstName(item.name)
      setNotice(name ? `Você desbloqueou ${name}.` : 'Conta desbloqueada.')
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const pending = pendingQuery.data ?? []
  const followers = followersQuery.data ?? []
  const blocked = blockedQuery.data ?? []

  return (
    <div className="overflow-x-clip">
      <BackLink to={backTo}>{backLabel}</BackLink>
      <PageHeader
        title="Privacidade"
        subtitle="Quem encontra seu perfil, quem segue você e quem está bloqueado."
      />

      {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}
      {actionError && (
        <div className="mb-4">
          <ErrorLine>{actionError}</ErrorLine>
        </div>
      )}

      {myProfileQuery.isPending ? (
        <LoadingLine>Carregando suas preferências</LoadingLine>
      ) : myProfileQuery.isError ? (
        <div className="jf-surface rounded-3xl p-5">
          <ErrorBlock message={errorMessage(myProfileQuery.error)} onRetry={() => myProfileQuery.refetch()} />
        </div>
      ) : !myProfile ? (
        <div className="space-y-8">
          <EmptyState
            title="Você não está no feed"
            art="historico"
            action={
              <Button asChild>
                <Link to="/comunidade/feed">Entrar no feed</Link>
              </Button>
            }
          >
            Seu perfil social não existe e ninguém vê seus treinos. Você pode entrar quando quiser.
          </EmptyState>

          {blocked.length > 0 && (
            <section aria-labelledby="blocked-heading">
              <h2 id="blocked-heading" className="jf-display mb-4 text-[1.75rem]">
                Bloqueados
              </h2>
              <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
                {blocked.map((item) => (
                  <BlockedRow key={item.uid} item={item} onUnblock={handleUnblock} busyUid={busyId} />
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          <section aria-labelledby="visibility-heading" className="jf-surface rounded-3xl p-5">
            <h2 id="visibility-heading" className="jf-display mb-1 text-[1.75rem]">
              Visibilidade do perfil
            </h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Troque entre fechado e aberto a qualquer hora.
            </p>
            <PrivacyChoiceGroup
              name="privacy-page-toggle"
              value={myProfile.private !== false}
              disabled={privacyMutation.isPending}
              onChange={(nextPrivate) => {
                if (nextPrivate !== (myProfile.private !== false)) {
                  privacyMutation.mutate(nextPrivate)
                }
              }}
            />
          </section>

          <section aria-labelledby="pending-heading">
            <div className="mb-4 flex items-baseline justify-between gap-2">
              <h2 id="pending-heading" className="jf-display text-[1.75rem]">
                Pedidos pendentes
              </h2>
              {pending.length > 0 && (
                <span className="jf-tabular text-sm font-semibold text-primary">
                  {plural(pending.length, 'pedido', 'pedidos')}
                </span>
              )}
            </div>
            {pendingQuery.isPending ? (
              <LoadingLine>Carregando pedidos</LoadingLine>
            ) : pendingQuery.isError ? (
              <div className="jf-surface rounded-3xl p-5">
                <ErrorBlock message={errorMessage(pendingQuery.error)} onRetry={() => pendingQuery.refetch()} />
              </div>
            ) : pending.length === 0 ? (
              <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">
                Nenhum pedido pendente.
              </p>
            ) : (
              <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
                {pending.map((item) => (
                  <PendingRequestRow
                    key={item.id}
                    item={item}
                    onAccept={handleAccept}
                    onDecline={handleDecline}
                    busyId={busyId}
                  />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="followers-heading">
            <div className="mb-4 flex items-baseline justify-between gap-2">
              <h2 id="followers-heading" className="jf-display text-[1.75rem]">
                Seguidores
              </h2>
              <span className="jf-tabular text-sm text-muted-foreground">
                {plural(followers.length, 'seguidor', 'seguidores')}
              </span>
            </div>
            {followersQuery.isPending ? (
              <LoadingLine>Carregando seguidores</LoadingLine>
            ) : followersQuery.isError ? (
              <div className="jf-surface rounded-3xl p-5">
                <ErrorBlock message={errorMessage(followersQuery.error)} onRetry={() => followersQuery.refetch()} />
              </div>
            ) : followers.length === 0 ? (
              <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">
                Ninguém segue você ainda.
              </p>
            ) : (
              <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
                {followers.map((item) => (
                  <FollowerRow key={item.id} item={item} onRemove={handleRemoveFollower} busyId={busyId} />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="blocked-heading">
            <div className="mb-4 flex items-baseline justify-between gap-2">
              <h2 id="blocked-heading" className="jf-display text-[1.75rem]">
                Bloqueados
              </h2>
              {blocked.length > 0 && (
                <span className="jf-tabular text-sm text-muted-foreground">{blocked.length}</span>
              )}
            </div>
            {blockedQuery.isPending ? (
              <LoadingLine>Carregando bloqueios</LoadingLine>
            ) : blockedQuery.isError ? (
              <div className="jf-surface rounded-3xl p-5">
                <ErrorBlock message={errorMessage(blockedQuery.error)} onRetry={() => blockedQuery.refetch()} />
              </div>
            ) : blocked.length === 0 ? (
              <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">
                Nenhuma conta bloqueada.
              </p>
            ) : (
              <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
                {blocked.map((item) => (
                  <BlockedRow key={item.uid} item={item} onUnblock={handleUnblock} busyUid={busyId} />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="leave-feed-heading" className="jf-surface rounded-3xl p-5">
            <h2 id="leave-feed-heading" className="jf-display text-[1.75rem]">
              Sair do feed
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Apaga seu perfil social, suas publicações no feed e suas conexões de seguir. Seus treinos, skills e dieta no app continuam salvos.
            </p>
            <ConfirmAction
              size="lg"
              className="mt-4 w-full"
              panelClassName="mt-4"
              icon={LogOut}
              label="Sair do feed"
              message="Tem certeza que quer sair do feed? Seu perfil social, seus posts e seguidores serão apagados. Seus treinos no app não mudam."
              confirmLabel="Confirmar e sair"
              pending={leaveMutation.isPending}
              onConfirm={() => leaveMutation.mutate()}
            />
          </section>
        </div>
      )}
    </div>
  )
}
