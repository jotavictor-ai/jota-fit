import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { CircleCheck, Globe, Lock, Send, Trash2, UsersRound } from 'lucide-react'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { CAPTION_MAX, buildWorkoutCard, cleanCaption, validateCaption } from '@/lib/social/model'
import { deleteWorkoutPost, joinSocialFeed, publishWorkoutPost } from '@/lib/social/service'
import { localDateKey } from '@/lib/training/dates'
import { cn } from '@/lib/utils'
import { FeedOptIn } from './FeedOptIn'
import { useInvalidateSocial, useMySocialProfile, usePublishedWorkoutPost } from './queries'
import { WorkoutCardBody } from './WorkoutPostCard'

// Encaixe no resumo pós-treino (SummaryPage): publica apenas o card do treino concluído com legenda opcional.
export function PublishWorkoutCard({ uid, session }) {
  const { user, profile } = useAuth()
  const invalidate = useInvalidateSocial()
  const [caption, setCaption] = useState('')
  const [joinSheetOpen, setJoinSheetOpen] = useState(false)
  const [composerOpen, setComposerOpen] = useState(false)

  const canPublish = Boolean(uid && session?.status === 'done' && session?.id)
  const myProfileQuery = useMySocialProfile(canPublish ? uid : null)
  const myProfile = myProfileQuery.data ?? null

  const publishedQuery = usePublishedWorkoutPost(
    uid,
    session?.id,
    Boolean(canPublish && myProfile),
  )

  const joinMutation = useMutation({
    mutationFn: (isPrivate) =>
      joinSocialFeed(uid, {
        name: profile?.name || user?.displayName || user?.email?.split('@')[0] || 'Atleta',
        photoURL: profile?.photoURL ?? user?.photoURL ?? null,
        isPrivate,
      }),
    onSuccess: () => {
      invalidate(uid)
      setJoinSheetOpen(false)
      setComposerOpen(true)
    },
  })

  const publishMutation = useMutation({
    mutationFn: () =>
      publishWorkoutPost({
        uid,
        socialProfile: myProfile,
        session,
        caption,
      }),
    onSuccess: () => {
      invalidate(uid)
      setComposerOpen(false)
      setCaption('')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (postId) => deleteWorkoutPost(uid, postId),
    onSuccess: () => {
      invalidate(uid)
    },
  })

  const previewCard = useMemo(() => {
    if (!canPublish || !myProfile) return null
    try {
      return buildWorkoutCard(
        session,
        { uid, name: myProfile.name, photoURL: myProfile.photoURL ?? null },
        cleanCaption(caption).slice(0, CAPTION_MAX),
      )
    } catch {
      return null
    }
  }, [canPublish, myProfile, session, uid, caption])

  if (!canPublish) return null

  if (myProfileQuery.isPending) {
    return (
      <section aria-label="Publicar no feed" className="jf-surface mt-8 rounded-3xl px-5 py-3">
        <LoadingLine>Verificando seu perfil no feed</LoadingLine>
      </section>
    )
  }

  if (myProfileQuery.isError) {
    return (
      <section aria-label="Publicar no feed" className="jf-surface mt-8 rounded-3xl p-5">
        <ErrorBlock message={errorMessage(myProfileQuery.error)} onRetry={() => myProfileQuery.refetch()} />
      </section>
    )
  }

  // Quem ainda não entrou no feed vê o convite para entrar e publicar.
  if (!myProfile) {
    return (
      <section aria-labelledby="publish-invite-heading" className="jf-surface mt-8 rounded-3xl p-5">
        <div className="flex items-start gap-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/[0.14] text-primary">
            <UsersRound className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="publish-invite-heading" className="jf-display text-[1.6rem] leading-none">
              Publicar no feed
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Entre no feed para compartilhar o card deste treino. Só os números do treino aparecem, nunca peso corporal ou comida.
            </p>
          </div>
        </div>
        <Button variant="secondary" className="mt-4 w-full" onClick={() => setJoinSheetOpen(true)}>
          Entrar no feed e publicar
        </Button>

        <Sheet
          open={joinSheetOpen}
          onClose={() => setJoinSheetOpen(false)}
          title="Entrar no feed"
          subtitle="Escolha a privacidade do seu perfil antes de publicar."
        >
          <FeedOptIn
            compact
            ctaLabel="Entrar e preparar publicação"
            pending={joinMutation.isPending}
            error={joinMutation.isError ? errorMessage(joinMutation.error) : null}
            onSubmit={(isPrivate) => joinMutation.mutate(isPrivate)}
          />
        </Sheet>
      </section>
    )
  }

  if (publishedQuery.isPending) {
    return (
      <section aria-label="Publicar no feed" className="jf-surface mt-8 rounded-3xl px-5 py-3">
        <LoadingLine>Conferindo publicação</LoadingLine>
      </section>
    )
  }

  if (publishedQuery.isError) {
    return (
      <section aria-label="Publicar no feed" className="jf-surface mt-8 rounded-3xl p-5">
        <ErrorBlock message={errorMessage(publishedQuery.error)} onRetry={() => publishedQuery.refetch()} />
      </section>
    )
  }

  const existing = publishedQuery.data

  if (existing?.hiddenByModeration) {
    return (
      <section aria-label="Publicação no feed" className="jf-surface mt-8 rounded-3xl p-5">
        <p className="text-sm text-muted-foreground">
          A publicação deste treino foi ocultada pela moderação.
        </p>
      </section>
    )
  }

  if (existing) {
    return (
      <section aria-labelledby="published-heading" className="jf-surface mt-8 rounded-3xl p-5">
        <div className="flex items-center gap-3">
          <CircleCheck className="size-5 shrink-0 text-accent" strokeWidth={2} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id="published-heading" className="font-semibold text-foreground">
              Publicado no feed
            </h2>
            <p className="text-sm text-muted-foreground">
              {myProfile.private ? 'Visível para seus seguidores aceitos.' : 'Visível para quem acompanha você no app.'}
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-2.5">
          <Button asChild variant="secondary" className="w-full">
            <Link to="/comunidade/feed">Ver no feed</Link>
          </Button>
          <ConfirmAction
            size="sm"
            className="w-full"
            icon={Trash2}
            label="Apagar publicação"
            message="Apagar esta publicação do feed? O treino continua salvo no seu histórico."
            confirmLabel="Apagar"
            pending={deleteMutation.isPending}
            onConfirm={() => deleteMutation.mutate(existing.id)}
          />
          {deleteMutation.isError && <ErrorLine>{errorMessage(deleteMutation.error)}</ErrorLine>}
        </div>
      </section>
    )
  }

  const captionLen = cleanCaption(caption).length
  const captionError = validateCaption(caption)
  const today = localDateKey()

  return (
    <section aria-labelledby="publish-workout-heading" className="jf-surface mt-8 rounded-3xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="publish-workout-heading" className="jf-display text-[1.75rem] leading-none">
          Publicar no feed
        </h2>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
          {myProfile.private ? (
            <Lock className="size-3.5 text-primary" aria-hidden="true" />
          ) : (
            <Globe className="size-3.5 text-primary" aria-hidden="true" />
          )}
          {myProfile.private ? 'Só seguidores aceitos' : 'Perfil aberto'}
        </span>
      </div>

      {!composerOpen ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Compartilhe o card deste treino com uma legenda opcional. Peso corporal, comida e medidas nunca entram.
          </p>
          <Button variant="secondary" className="mt-4 w-full" onClick={() => setComposerOpen(true)}>
            <Send />
            Preparar publicação
          </Button>
        </>
      ) : (
        <div className="mt-4 space-y-4">
          {previewCard && (
            <div className="border-y border-border/70 py-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Prévia do card no feed</p>
              <WorkoutCardBody card={previewCard} today={today} />
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <label htmlFor="publish-caption" className="text-sm font-medium text-secondary-foreground">
                Legenda <span className="font-normal text-muted-foreground">(opcional)</span>
              </label>
              <span
                className={cn(
                  'jf-tabular text-xs',
                  captionLen > CAPTION_MAX ? 'text-destructive' : 'text-muted-foreground',
                )}
              >
                {captionLen}/{CAPTION_MAX}
              </span>
            </div>
            <textarea
              id="publish-caption"
              rows={3}
              maxLength={CAPTION_MAX + 20}
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="Como foi o treino hoje?"
              disabled={publishMutation.isPending}
              aria-invalid={Boolean(captionError)}
              className="w-full resize-none rounded-xl bg-background px-4 py-3 text-[15px] text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input)),inset_0_1px_2px_hsl(0_0%_0%/0.4)] transition-shadow duration-150 ease-out placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary)),inset_0_1px_2px_hsl(0_0%_0%/0.4)] focus-visible:outline-none disabled:opacity-50"
            />
          </div>

          {captionError && <ErrorLine>{captionError}</ErrorLine>}
          {publishMutation.isError && <ErrorLine>{errorMessage(publishMutation.error)}</ErrorLine>}

          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={publishMutation.isPending}
              onClick={() => setComposerOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="flex-1"
              disabled={publishMutation.isPending || Boolean(captionError) || !previewCard}
              onClick={() => publishMutation.mutate()}
            >
              {publishMutation.isPending ? <Spinner className="size-4 text-primary-foreground" /> : <Send />}
              Publicar no feed
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
