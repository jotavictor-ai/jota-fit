import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronRight, Copy, Link2, Share2, UserPlus, Users } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { ConfirmAction } from '@/components/ConfirmAction'
import { PageHeader } from '@/components/EmptyState'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { createInvite, deleteInvite, revokeInvite } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
import { NOTE_MAX, inviteLink, isExpired, toMillis, validateNote } from '@/lib/invite-model'
import { dayMonth, plural } from '@/lib/utils'
import { keys, useOpenInvites, useStudents } from './queries'
import { useShareFeedback } from './useShareFeedback'

function linkFor(token) {
  return inviteLink(window.location.origin, token)
}

function sharePayload(personalName, token) {
  return {
    title: 'Convite para o Jota Fit',
    text: `${personalName} te convidou para treinar no Jota Fit.`,
    url: linkFor(token),
  }
}

function Feedback({ message }) {
  return (
    <p aria-live="polite" className="min-h-0 text-sm text-muted-foreground empty:hidden">
      {message}
    </p>
  )
}

// ---------- Convidar ----------

function InvitePanel({ uid, personalName }) {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState('closed') // closed | form | done
  const [note, setNote] = useState('')
  const [error, setError] = useState(null)
  const [created, setCreated] = useState(null)
  const feedback = useShareFeedback()
  const doneHeading = useRef(null)

  const mutation = useMutation({
    mutationFn: () => createInvite({ personalUid: uid, personalName, note }),
    onSuccess: (invite) => {
      setCreated(invite)
      setNote('')
      setMode('done')
      queryClient.invalidateQueries({ queryKey: keys.invites(uid) })
    },
    onError: (err) => setError(errorMessage(err)),
  })

  useEffect(() => {
    if (mode === 'done') doneHeading.current?.focus()
  }, [mode])

  if (mode === 'closed') {
    return (
      <Button size="lg" className="w-full" onClick={() => setMode('form')}>
        <UserPlus />
        Convidar aluno
      </Button>
    )
  }

  if (mode === 'done' && created) {
    const url = linkFor(created.id)
    return (
      <section aria-labelledby="invite-done" className="jf-surface jf-toast rounded-3xl p-5">
        <h2 id="invite-done" ref={doneHeading} tabIndex={-1} className="jf-display scroll-mt-24 text-[1.75rem] focus-visible:outline-none">
          Link pronto
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Vale até {dayMonth(toMillis(created.expiresAt))}, para uma pessoa só. Mande pelo WhatsApp ou onde preferir.
        </p>
        <label htmlFor="invite-link" className="sr-only">
          Link do convite
        </label>
        <Input
          id="invite-link"
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
          className="mt-4 truncate text-[15px] text-secondary-foreground"
        />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => feedback.copy(url)}>
            {feedback.result === 'copied' ? <Check className="text-accent" /> : <Copy />}
            {feedback.result === 'copied' ? 'Copiado' : 'Copiar'}
          </Button>
          <Button onClick={() => feedback.share(sharePayload(personalName, created.id))}>
            <Share2 />
            Compartilhar
          </Button>
        </div>
        <div className="mt-3">
          <Feedback message={feedback.result === 'failed' ? feedback.message : null} />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setMode('form')}>
            <Link2 />
            Gerar outro link
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setMode('closed')}>
            Fechar
          </Button>
        </div>
      </section>
    )
  }

  function handleSubmit(event) {
    event.preventDefault()
    const problem = validateNote(note)
    setError(problem)
    if (!problem) mutation.mutate()
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-labelledby="invite-form" className="jf-surface jf-toast rounded-3xl p-5">
      <h2 id="invite-form" className="jf-display text-[1.75rem]">
        Convidar aluno
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        O link vale 7 dias e serve para uma pessoa. Quem abrir entra no app e aceita.
      </p>
      <label htmlFor="invite-note" className="mt-5 block text-sm font-medium text-secondary-foreground">
        Nota <span className="font-normal text-muted-foreground">(opcional, para lembrar de quem é)</span>
      </label>
      <Input
        id="invite-note"
        autoFocus
        maxLength={NOTE_MAX}
        autoCapitalize="sentences"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'invite-error' : undefined}
        disabled={mutation.isPending}
        className="mt-2"
      />
      <div className="mt-3">
        <ErrorLine id="invite-error">{error}</ErrorLine>
      </div>
      <div className="mt-3 flex gap-2">
        <Button type="button" variant="ghost" onClick={() => setMode('closed')} disabled={mutation.isPending}>
          Cancelar
        </Button>
        <Button type="submit" className="flex-1" disabled={mutation.isPending}>
          {mutation.isPending ? <Spinner className="size-[18px] text-primary-foreground" /> : <Link2 />}
          Gerar link
        </Button>
      </div>
    </form>
  )
}

// ---------- Alunos ----------

function StudentRow({ link }) {
  const since = dayMonth(toMillis(link.createdAt))
  return (
    <li>
      <Link
        to={`/alunos/${link.alunoId}`}
        className="flex min-h-[4.5rem] items-center gap-3 px-5 py-3 transition-colors duration-150 ease-out hover:bg-secondary/50 focus-visible:-outline-offset-2"
      >
        <Avatar name={link.alunoName} photoURL={link.alunoPhotoURL} className="size-11" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{link.alunoName}</span>
          {since && <span className="block truncate text-sm text-muted-foreground">Desde {since}</span>}
        </span>
        <StatusPill status={link.status} />
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  )
}

function StudentsSection({ query }) {
  const students = [...(query.data ?? [])].sort((a, b) => (a.status === b.status ? 0 : a.status === 'active' ? -1 : 1))

  let body
  if (query.isPending) body = <LoadingLine>Carregando alunos</LoadingLine>
  else if (query.isError) body = <ErrorBlock message={errorMessage(query.error)} onRetry={() => query.refetch()} />
  else if (students.length === 0) {
    body = (
      <div className="jf-surface rounded-3xl p-6">
        <Users className="size-7 text-primary" strokeWidth={1.75} aria-hidden="true" />
        <p className="mt-4 text-lg font-semibold">Nenhum aluno ainda</p>
        <p className="mt-1 max-w-[60ch] text-muted-foreground">
          Gere um link, mande para o aluno e, quando ele aceitar, ele aparece aqui.
        </p>
      </div>
    )
  } else {
    body = (
      <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
        {students.map((link) => (
          <StudentRow key={link.id} link={link} />
        ))}
      </ul>
    )
  }

  return (
    <section aria-labelledby="students-heading" className="mt-10">
      <h2 id="students-heading" className="jf-display mb-4 text-[1.75rem]">
        Seus alunos
      </h2>
      {body}
    </section>
  )
}

// ---------- Convites abertos ----------

function InviteRow({ invite, uid }) {
  const queryClient = useQueryClient()
  const feedback = useShareFeedback()
  const [now] = useState(() => Date.now())
  const expired = isExpired(invite, now)
  const date = dayMonth(toMillis(invite.expiresAt))

  const mutation = useMutation({
    mutationFn: () => (expired ? deleteInvite(invite.id) : revokeInvite(invite.id)),
    onSuccess: () => {
      queryClient.setQueryData(keys.invites(uid), (old) => old?.filter((item) => item.id !== invite.id))
    },
  })

  return (
    <li className="px-5 py-4">
      <p className="truncate font-semibold">{invite.note || 'Convite sem nota'}</p>
      <p className={expired ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
        {expired ? `Expirou em ${date}` : `Vale até ${date}`}
      </p>
      <div className="mt-3 flex flex-wrap items-start gap-2">
        {expired ? (
          <Button variant="ghost" size="sm" className="-ml-2" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending && <Spinner className="size-4" />}
            Apagar
          </Button>
        ) : (
          <>
            <Button variant="secondary" size="sm" onClick={() => feedback.copy(linkFor(invite.id))}>
              {feedback.result === 'copied' ? <Check className="text-accent" /> : <Copy />}
              {feedback.result === 'copied' ? 'Copiado' : 'Copiar link'}
            </Button>
            <ConfirmAction
              size="sm"
              panelClassName="basis-full"
              label="Revogar"
              message="Quem tiver esse link não consegue mais entrar por ele."
              confirmLabel="Revogar convite"
              pending={mutation.isPending}
              onConfirm={() => mutation.mutate()}
            />
          </>
        )}
      </div>
      <div className="mt-2 space-y-2">
        <Feedback message={feedback.message} />
        {mutation.isError && <ErrorLine>{errorMessage(mutation.error)}</ErrorLine>}
      </div>
    </li>
  )
}

function InvitesSection({ query, uid }) {
  if (query.isPending) return null
  if (query.isError) {
    return (
      <section aria-labelledby="invites-heading" className="mt-10">
        <h2 id="invites-heading" className="jf-display mb-4 text-[1.75rem]">
          Convites abertos
        </h2>
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      </section>
    )
  }
  if (query.data.length === 0) return null

  return (
    <section aria-labelledby="invites-heading" className="mt-10">
      <h2 id="invites-heading" className="jf-display mb-4 text-[1.75rem]">
        Convites abertos
      </h2>
      <ul className="jf-surface divide-y divide-border/70 rounded-3xl">
        {query.data.map((invite) => (
          <InviteRow key={invite.id} invite={invite} uid={uid} />
        ))}
      </ul>
    </section>
  )
}

export function StudentsPage() {
  const { user, profile } = useAuth()
  const students = useStudents()
  const invites = useOpenInvites()

  let subtitle = 'Quem treina com você.'
  if (students.data?.length) {
    const active = students.data.filter((link) => link.status === 'active').length
    const paused = students.data.length - active
    subtitle = plural(active, 'aluno ativo', 'alunos ativos') + (paused ? `, ${plural(paused, 'pausado', 'pausados')}` : '')
  }

  return (
    <>
      <PageHeader title="Alunos" subtitle={subtitle} />
      <InvitePanel uid={user.uid} personalName={profile.name} />
      <StudentsSection query={students} />
      <InvitesSection query={invites} uid={user.uid} />
    </>
  )
}
