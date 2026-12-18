import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { ChevronRight, Globe, Lock, Shield, UserPlus } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Notice } from '@/components/Notice'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { CommunityHeader } from '@/features/community/CommunityTabs'
import { errorMessage } from '@/lib/errors'
import { FEED_PAGE_SIZE } from '@/lib/social/model'
import { deleteWorkoutPost, joinSocialFeed } from '@/lib/social/service'
import { localDateKey } from '@/lib/training/dates'
import { firstName, plural } from '@/lib/utils'
import { FeedOptIn } from './FeedOptIn'
import { FindPeopleSheet } from './FindPeopleSheet'
import {
  useFeedPosts,
  useFollowing,
  useInvalidateSocial,
  useMySocialProfile,
  usePendingRequests,
} from './queries'
import { BlockConfirmSheet, ReportSheet } from './ReportSheet'
import { WorkoutPostCard } from './WorkoutPostCard'

export function FeedPage() {
  const { user, profile } = useAuth()
  const uid = user.uid
  const invalidate = useInvalidateSocial()
  const [findOpen, setFindOpen] = useState(false)
  const [reportTarget, setReportTarget] = useState(null)
  const [blockTarget, setBlockTarget] = useState(null)
  const [page, setPage] = useState(1)
  const [perAuthorLimit, setPerAuthorLimit] = useState(10)
  const [notice, setNotice] = useState('')

  const myProfileQuery = useMySocialProfile(uid)
  const myProfile = myProfileQuery.data ?? null
  const inFeed = Boolean(myProfile)

  const followingQuery = useFollowing(uid, inFeed)
  const pendingQuery = usePendingRequests(uid, inFeed)
  const followingUids = (followingQuery.data ?? []).map((item) => item.target)

  const feedQuery = useFeedPosts(uid, {
    followingUids,
    page,
    perAuthorLimit,
    enabled: inFeed && followingQuery.isSuccess,
  })

  const joinMutation = useMutation({
    mutationFn: (isPrivate) =>
      joinSocialFeed(uid, {
        name: profile?.name || user?.displayName || user?.email?.split('@')[0] || 'Atleta',
        photoURL: profile?.photoURL ?? user?.photoURL ?? null,
        isPrivate,
      }),
    onSuccess: (created) => {
      invalidate(uid)
      setNotice(created.private ? 'Você entrou no feed com perfil fechado.' : 'Você entrou no feed com perfil aberto.')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (post) => deleteWorkoutPost(uid, post.id),
    onSuccess: () => {
      invalidate(uid)
      setNotice('Publicação apagada.')
    },
  })

  async function handleDeletePost(post) {
    try {
      await deleteMutation.mutateAsync(post)
      return true
    } catch {
      return false
    }
  }

  function handleLoadMore() {
    setPage((current) => current + 1)
    if (feedQuery.data?.hitAuthorCap) {
      setPerAuthorLimit((current) => current + FEED_PAGE_SIZE)
    }
  }

  const today = localDateKey()
  const pendingCount = pendingQuery.data?.length ?? 0
  const posts = feedQuery.data?.items ?? []

  return (
    <div className="overflow-x-clip">
      <CommunityHeader subtitle="Treinos concluídos de quem você segue." />

      {notice && <Notice onClose={() => setNotice('')}>{notice}</Notice>}

      {myProfileQuery.isPending ? (
        <LoadingLine>Carregando seu perfil no feed</LoadingLine>
      ) : myProfileQuery.isError ? (
        <div className="jf-surface rounded-3xl p-5">
          <ErrorBlock message={errorMessage(myProfileQuery.error)} onRetry={() => myProfileQuery.refetch()} />
        </div>
      ) : !myProfile ? (
        <FeedOptIn
          onSubmit={(isPrivate) => joinMutation.mutate(isPrivate)}
          pending={joinMutation.isPending}
          error={joinMutation.isError ? errorMessage(joinMutation.error) : null}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <Link
              to={`/comunidade/pessoa/${uid}`}
              aria-label={`Seu perfil: ${myProfile.private ? 'Perfil fechado' : 'Perfil aberto'}`}
              className="jf-press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-card px-2.5 text-[13px] font-semibold text-secondary-foreground shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.07)] hover:text-foreground sm:px-3.5"
            >
              {myProfile.private ? (
                <Lock className="size-3.5 text-primary" aria-hidden="true" />
              ) : (
                <Globe className="size-3.5 text-primary" aria-hidden="true" />
              )}
              <span>{myProfile.private ? 'Fechado' : 'Aberto'}</span>
            </Link>

            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                className="gap-1.5 px-2.5 text-[13px] [&_svg]:size-3.5 sm:px-3.5"
                onClick={() => setFindOpen(true)}
              >
                <UserPlus />
                Encontrar
              </Button>
              <Button
                asChild
                variant="secondary"
                size="sm"
                className="gap-1.5 px-2.5 text-[13px] [&_svg]:size-3.5 sm:px-3.5"
              >
                <Link to="/comunidade/privacidade" state={{ from: '/comunidade/feed' }}>
                  <Shield />
                  Privacidade
                  {pendingCount > 0 && (
                    <span className="jf-num ml-0.5 grid min-w-5 place-items-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-bold text-primary-foreground">
                      {pendingCount}
                    </span>
                  )}
                </Link>
              </Button>
            </div>
          </div>

          {pendingCount > 0 && (
            <Link
              to="/comunidade/privacidade"
              state={{ from: '/comunidade/feed' }}
              className="jf-surface-2 jf-press flex min-h-14 items-center justify-between gap-3 rounded-2xl px-4 py-3"
            >
              <span className="min-w-0 text-sm font-semibold text-foreground">
                {plural(pendingCount, 'pedido pendente para seguir', 'pedidos pendentes para seguir')}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">
                Revisar
                <ChevronRight className="size-4" aria-hidden="true" />
              </span>
            </Link>
          )}

          {followingQuery.isError ? (
            <div className="jf-surface rounded-3xl p-5">
              <ErrorBlock message={errorMessage(followingQuery.error)} onRetry={() => followingQuery.refetch()} />
            </div>
          ) : followingQuery.isPending || feedQuery.isPending ? (
            <LoadingLine>Carregando o feed</LoadingLine>
          ) : feedQuery.isError ? (
            <div className="jf-surface rounded-3xl p-5">
              <ErrorBlock message={errorMessage(feedQuery.error)} onRetry={() => feedQuery.refetch()} />
            </div>
          ) : posts.length === 0 ? (
            <EmptyState
              title="Seu feed está vazio"
              art="historico"
              action={
                <>
                  <Button onClick={() => setFindOpen(true)}>
                    <UserPlus />
                    Encontre pessoas
                  </Button>
                  <Button asChild variant="secondary">
                    <Link to="/treino/historico">Ver treinos concluídos</Link>
                  </Button>
                </>
              }
            >
              Siga pessoas para acompanhar os treinos delas ou publique um card no fim da sua próxima sessão.
            </EmptyState>
          ) : (
            <>
              <div className="space-y-4">
                {posts.map((post) => (
                  <WorkoutPostCard
                    key={`${post.authorUid}/${post.id}`}
                    post={post}
                    viewerUid={uid}
                    today={today}
                    onDelete={handleDeletePost}
                    deleting={deleteMutation.isPending}
                    deleteError={deleteMutation.isError ? deleteMutation.error : null}
                    onReport={(item) =>
                      setReportTarget({
                        kind: 'post',
                        path: `social/${item.authorUid}/posts/${item.id}`,
                        ownerUid: item.authorUid,
                        label: `${item.workoutName} · ${item.authorName}`,
                      })
                    }
                    onBlock={(item) =>
                      setBlockTarget({
                        uid: item.authorUid,
                        name: item.authorName,
                      })
                    }
                  />
                ))}
              </div>

              {feedQuery.data?.hasMore && (
                <div className="pt-1">
                  <Button
                    variant="secondary"
                    size="lg"
                    className="w-full"
                    onClick={handleLoadMore}
                    disabled={feedQuery.isFetching}
                  >
                    {feedQuery.isFetching && <Spinner className="size-4" />}
                    {feedQuery.isFetching ? 'Carregando mais treinos' : 'Carregar mais'}
                  </Button>
                </div>
              )}
              {deleteMutation.isError && <ErrorLine>{errorMessage(deleteMutation.error)}</ErrorLine>}
            </>
          )}
        </div>
      )}

      <FindPeopleSheet open={findOpen} onClose={() => setFindOpen(false)} uid={uid} />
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
