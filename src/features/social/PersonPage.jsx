import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { Clock, Flag, Globe, Lock, MoreHorizontal, Shield, ShieldBan, UserCheck, UserPlus, UserX } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { BackLink } from '@/components/BackLink'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Notice } from '@/components/Notice'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { FEED_PAGE_SIZE, followButtonState } from '@/lib/social/model'
import {
  deleteFollow,
  deleteWorkoutPost,
  followPerson,
  unblockUser,
} from '@/lib/social/service'
import { useMyBlocks } from '@/lib/social/shared'
import { localDateKey } from '@/lib/training/dates'
import { firstName } from '@/lib/utils'
import {
  useAuthorPosts,
  useFollowRelation,
  useInvalidateSocial,
  useMySocialProfile,
  useSocialProfile,
} from './queries'
import { BlockConfirmSheet, ReportSheet } from './ReportSheet'
import { WorkoutPostCard } from './WorkoutPostCard'

export function PersonPage() {
  const { personUid } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const uid = user.uid
  const invalidate = useInvalidateSocial()
  const [pageSize, setPageSize] = useState(FEED_PAGE_SIZE)
  const [notice, setNotice] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [reportTarget, setReportTarget] = useState(null)
  const [blockTarget, setBlockTarget] = useState(null)

  const isSelf = uid === personUid
  const myProfileQuery = useMySocialProfile(uid)
  const targetQuery = useSocialProfile(personUid)
  const blocksQuery = useMyBlocks(uid)
  const followQuery = useFollowRelation(uid, personUid)

  const targetProfile = targetQuery.data ?? null
  const blockedByMe = Boolean(blocksQuery.data?.has(personUid))
  const follow = followQuery.data ?? null

  const canSeePosts =
    Boolean(targetProfile) &&
    !blockedByMe &&
    (isSelf || !targetProfile.private || follow?.status === 'accepted')

  const postsQuery = useAuthorPosts(personUid, { enabled: canSeePosts, pageSize })

  const followMutation = useMutation({
    mutationFn: async (action) => {
      if (action === 'follow') {
        return followPerson({
          followerUid: uid,
          followerProfile: myProfileQuery.data,
          targetUid: personUid,
          targetProfile,
        })
      }
      if (action === 'unfollow' || action === 'cancel') {
        await deleteFollow(uid, personUid)
        return null
      }
      if (action === 'unblock') {
        await unblockUser(uid, personUid)
        return null
      }
      return null
    },
    onSuccess: (result, action) => {
      invalidate(uid)
      if (action === 'follow') {
        setNotice(result?.status === 'pending' ? 'Pedido enviado.' : `Agora você segue ${firstName(targetProfile?.name)}.`)
      } else if (action === 'unfollow') {
        setNotice(`Você deixou de seguir ${firstName(targetProfile?.name)}.`)
      } else if (action === 'cancel') {
        setNotice('Pedido cancelado.')
      } else if (action === 'unblock') {
        const name = firstName(targetProfile?.name)
        setNotice(name ? `Você desbloqueou ${name}.` : 'Conta desbloqueada.')
      }
    },
  })

  const deletePostMutation = useMutation({
    mutationFn: (post) => deleteWorkoutPost(uid, post.id),
    onSuccess: () => {
      invalidate(uid)
      setNotice('Publicação apagada.')
    },
  })

  async function handleDeletePost(post) {
    try {
      await deletePostMutation.mutateAsync(post)
      return true
    } catch {
      return false
    }
  }

  const buttonState = followButtonState({
    viewerUid: uid,
    targetUid: personUid,
    targetProfile,
    follow,
    blockedByMe,
    viewerHasProfile: Boolean(myProfileQuery.data),
  })

  function handleFollowAction() {
    if (buttonState.action === 'join') {
      navigate('/comunidade/feed')
      return
    }
    if (buttonState.action) {
      followMutation.mutate(buttonState.action)
    }
  }

  const today = localDateKey()

  if (targetQuery.isPending) {
    return (
      <>
        <BackLink to="/comunidade/feed">Feed</BackLink>
        <LoadingLine>Carregando perfil</LoadingLine>
      </>
    )
  }

  if (targetQuery.isError && targetQuery.error?.code !== 'permission-denied') {
    return (
      <>
        <BackLink to="/comunidade/feed">Feed</BackLink>
        <div className="jf-surface mt-4 rounded-3xl p-5">
          <ErrorBlock message={errorMessage(targetQuery.error)} onRetry={() => targetQuery.refetch()} />
        </div>
      </>
    )
  }

  if (!targetProfile) {
    return (
      <div className="overflow-x-clip">
        <BackLink to="/comunidade/feed">Feed</BackLink>
        <EmptyState
          title="Perfil indisponível"
          art="historico"
          className="mt-4"
          action={
            <Button asChild variant="secondary">
              <Link to="/comunidade/feed">Voltar ao feed</Link>
            </Button>
          }
        >
          Esta pessoa ainda não entrou no feed ou o perfil não pode ser visto agora.
        </EmptyState>
      </div>
    )
  }

  const isPrivate = targetProfile.private !== false
  const targetFirst = firstName(targetProfile.name) || 'esta pessoa'
  const posts = postsQuery.data?.items ?? []

  return (
    <div className="overflow-x-clip">
      <BackLink to="/comunidade/feed">Feed</BackLink>

      {notice && (
        <div className="mt-3">
          <Notice onClose={() => setNotice('')}>{notice}</Notice>
        </div>
      )}

      <header className="jf-surface mt-3 rounded-3xl p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <Avatar
            name={targetProfile.name}
            photoURL={targetProfile.photoURL}
            className="size-16 bg-primary/15 text-xl text-primary"
          />
          <div className="min-w-0 flex-1">
            <h1 className="jf-display break-words text-[2.25rem] leading-[0.98]">{targetProfile.name}</h1>
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
              {isPrivate ? (
                <Lock className="size-3.5 text-primary" aria-hidden="true" />
              ) : (
                <Globe className="size-3.5 text-primary" aria-hidden="true" />
              )}
              <span>{isPrivate ? 'Perfil fechado' : 'Perfil aberto'}</span>
            </p>
          </div>
        </div>

        <div className="mt-5">
          {isSelf ? (
            <Button asChild variant="secondary" className="w-full">
              <Link to="/comunidade/privacidade" state={{ from: `/comunidade/pessoa/${personUid}` }}>
                <Shield />
                Privacidade do feed
              </Link>
            </Button>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <Button
                  variant={
                    buttonState.tone === 'primary'
                      ? 'default'
                      : buttonState.tone === 'danger'
                        ? 'danger'
                        : 'secondary'
                  }
                  className="flex-1"
                  disabled={followMutation.isPending || !buttonState.action}
                  onClick={handleFollowAction}
                >
                  {followMutation.isPending ? (
                    <Spinner className="size-4" />
                  ) : buttonState.status === 'following' ? (
                    <UserCheck />
                  ) : buttonState.status === 'requested' ? (
                    <Clock />
                  ) : buttonState.status === 'blocked' ? (
                    <UserX />
                  ) : (
                    <UserPlus />
                  )}
                  {buttonState.status === 'blocked' ? 'Desbloquear' : buttonState.label}
                </Button>
                <Button
                  size="icon"
                  variant="secondary"
                  className="size-12 shrink-0"
                  aria-label={`Mais opções para ${targetProfile.name}`}
                  onClick={() => setMenuOpen(true)}
                >
                  <MoreHorizontal />
                </Button>
              </div>
              {followMutation.isError && <ErrorLine>{errorMessage(followMutation.error)}</ErrorLine>}
            </div>
          )}
        </div>
      </header>

      <section aria-labelledby="person-posts-heading" className="mt-8">
        <h2 id="person-posts-heading" className="jf-display mb-4 text-[1.75rem]">
          Treinos publicados
        </h2>

        {blockedByMe ? (
          <div className="jf-surface rounded-3xl p-5">
            <p className="font-semibold text-foreground">Você bloqueou {targetFirst}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Enquanto o bloqueio estiver ativo, os treinos desta conta ficam ocultos para você.
            </p>
          </div>
        ) : !canSeePosts ? (
          <div className="jf-surface rounded-3xl p-5">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                <Lock className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-foreground">Perfil fechado</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {follow?.status === 'pending'
                    ? `Seu pedido já foi enviado. Quando ${targetFirst} aceitar, os treinos aparecem aqui.`
                    : `Peça para seguir para ver os treinos que ${targetFirst} publicar.`}
                </p>
              </div>
            </div>
          </div>
        ) : postsQuery.isPending ? (
          <LoadingLine>Carregando publicações</LoadingLine>
        ) : postsQuery.isError ? (
          <div className="jf-surface rounded-3xl p-5">
            <ErrorBlock message={errorMessage(postsQuery.error)} onRetry={() => postsQuery.refetch()} />
          </div>
        ) : posts.length === 0 ? (
          <p className="jf-surface rounded-3xl px-5 py-5 text-muted-foreground">
            {isSelf
              ? 'Você ainda não publicou nenhum treino. Ao concluir uma sessão, toque em Publicar no feed.'
              : `${targetFirst} ainda não publicou nenhum treino.`}
          </p>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <WorkoutPostCard
                key={post.id}
                post={post}
                viewerUid={uid}
                today={today}
                showAuthorHeader={false}
                onDelete={isSelf ? handleDeletePost : undefined}
                deleting={deletePostMutation.isPending}
                deleteError={deletePostMutation.isError ? deletePostMutation.error : null}
                onReport={
                  isSelf
                    ? undefined
                    : (item) =>
                        setReportTarget({
                          kind: 'post',
                          path: `social/${item.authorUid}/posts/${item.id}`,
                          ownerUid: item.authorUid,
                          label: `${item.workoutName} · ${item.authorName}`,
                        })
                }
                onBlock={
                  isSelf
                    ? undefined
                    : () => setBlockTarget({ uid: personUid, name: targetProfile.name })
                }
              />
            ))}
            {postsQuery.data?.hasMore && (
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={() => setPageSize((current) => current + FEED_PAGE_SIZE)}
                disabled={postsQuery.isFetching}
              >
                {postsQuery.isFetching && <Spinner className="size-4" />}
                Carregar mais
              </Button>
            )}
          </div>
        )}
      </section>

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={targetProfile.name}>
        <div className="space-y-2.5 pt-1">
          <Button
            variant="secondary"
            size="lg"
            className="w-full justify-start"
            onClick={() => {
              setMenuOpen(false)
              setReportTarget({
                kind: 'perfil',
                path: `profiles/${personUid}`,
                ownerUid: personUid,
                label: targetProfile.name,
              })
            }}
          >
            <Flag />
            Denunciar perfil
          </Button>
          {!blockedByMe && (
            <Button
              variant="danger"
              size="lg"
              className="w-full justify-start"
              onClick={() => {
                setMenuOpen(false)
                setBlockTarget({ uid: personUid, name: targetProfile.name })
              }}
            >
              <ShieldBan />
              Bloquear {targetFirst}
            </Button>
          )}
        </div>
      </Sheet>

      <ReportSheet
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        uid={uid}
        target={reportTarget}
      />

      <BlockConfirmSheet
        open={Boolean(blockTarget)}
        onClose={() => setBlockTarget(null)}
        uid={uid}
        target={blockTarget}
        onBlocked={(blocked) => {
          invalidate(uid)
          const name = firstName(blocked?.name)
          setNotice(name ? `Você bloqueou ${name}.` : 'Conta bloqueada.')
        }}
      />
    </div>
  )
}
