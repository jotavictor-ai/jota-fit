import { Link, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarRange, ChevronLeft, Dumbbell, Pause, Play, UserMinus } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { InfoRow } from '@/components/InfoRow'
import { Spinner } from '@/components/StatusScreen'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { getStudentLink, getStudentProfile, removeLink, setLinkStatus } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
import { toMillis } from '@/lib/invite-model'
import { dayMonth, firstName } from '@/lib/utils'
import { keys } from './queries'

const UPCOMING = [
  { icon: Dumbbell, title: 'Programa de treino', text: 'Você monta os dias e os exercícios deste aluno.', phase: 2 },
  { icon: CalendarRange, title: 'Semana', text: 'Treinos feitos e dieta da semana, contra a meta.', phase: 5 },
]

function BackLink() {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-3 mt-2">
      <Link to="/alunos">
        <ChevronLeft />
        Alunos
      </Link>
    </Button>
  )
}

export function StudentPage() {
  const { alunoId } = useParams()
  const { user } = useAuth()
  const uid = user.uid
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const linkKey = ['student', uid, alunoId]

  const linkQuery = useQuery({ queryKey: linkKey, queryFn: () => getStudentLink(uid, alunoId) })
  const link = linkQuery.data
  const active = link?.status === 'active'

  // Perfil completo só com vínculo ativo (as regras negam pausado); a lista usa o nome guardado no vínculo.
  const profileQuery = useQuery({
    queryKey: ['studentProfile', alunoId],
    queryFn: () => getStudentProfile(alunoId),
    enabled: active,
  })

  const statusMutation = useMutation({
    mutationFn: (status) => setLinkStatus(uid, alunoId, status),
    onSuccess: (_data, status) => {
      queryClient.setQueryData(linkKey, (old) => old && { ...old, status })
      queryClient.invalidateQueries({ queryKey: keys.students(uid) })
    },
  })

  const removeMutation = useMutation({
    mutationFn: () => removeLink(uid, alunoId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: linkKey })
      queryClient.invalidateQueries({ queryKey: keys.students(uid) })
      navigate('/alunos', { replace: true })
    },
  })

  if (linkQuery.isPending) {
    return (
      <>
        <BackLink />
        <LoadingLine>Abrindo aluno</LoadingLine>
      </>
    )
  }

  if (linkQuery.isError) {
    return (
      <>
        <BackLink />
        <ErrorBlock message={errorMessage(linkQuery.error)} onRetry={() => linkQuery.refetch()} />
      </>
    )
  }

  if (!link) {
    return (
      <>
        <BackLink />
        <h1 className="jf-display mt-4 text-[2.5rem]">Aluno não encontrado</h1>
        <p className="mt-2 text-muted-foreground">Esse aluno não está mais na sua lista.</p>
      </>
    )
  }

  const profile = profileQuery.data
  const name = profile?.name || link.alunoName
  const first = firstName(name)
  const since = dayMonth(toMillis(link.createdAt))
  const busy = statusMutation.isPending || removeMutation.isPending

  let email = profile?.email
  if (!active) email = <span className="text-muted-foreground">Aparece com o vínculo ativo</span>
  else if (profileQuery.isPending) email = <Spinner className="ml-auto size-4" />
  else if (profileQuery.isError) email = <span className="text-muted-foreground">Não carregou</span>

  return (
    <>
      <BackLink />

      <header className="mb-8 mt-4 flex items-center gap-4">
        <Avatar
          name={name}
          email={profile?.email}
          photoURL={profile?.photoURL ?? link.alunoPhotoURL}
          className="size-[4.5rem] text-xl"
        />
        <div className="min-w-0">
          <h1 className="jf-display truncate text-[2.5rem]">{name}</h1>
          <StatusPill status={link.status} className="mt-1.5" />
        </div>
      </header>

      <dl className="jf-surface divide-y divide-border/70 rounded-3xl">
        <InfoRow label="E-mail">{email}</InfoRow>
        <InfoRow label="Desde">{since || 'Agora'}</InfoRow>
        <InfoRow label="Status">{active ? 'Ativo' : 'Pausado'}</InfoRow>
      </dl>

      <p className="mt-3 px-1 text-sm text-muted-foreground">
        {active
          ? `Pausando, você deixa de ver os dados de ${first}. ${first} continua usando o app.`
          : `Pausado: você não vê os dados de ${first} até retomar.`}
      </p>

      <div className="mt-6 grid gap-3">
        <Button
          variant="secondary"
          onClick={() => statusMutation.mutate(active ? 'paused' : 'active')}
          disabled={busy}
        >
          {statusMutation.isPending ? <Spinner className="size-[18px]" /> : active ? <Pause /> : <Play />}
          {active ? 'Pausar acompanhamento' : 'Retomar acompanhamento'}
        </Button>
        <ConfirmAction
          icon={UserMinus}
          label="Remover aluno"
          message={`Remover ${first}? O aluno sai da sua lista e você deixa de ver os dados. Para voltar, só com um convite novo.`}
          confirmLabel="Remover"
          pending={removeMutation.isPending}
          onConfirm={() => removeMutation.mutate()}
        />
        <ErrorLine>{(statusMutation.error || removeMutation.error) && errorMessage(statusMutation.error || removeMutation.error)}</ErrorLine>
      </div>

      <section aria-labelledby="upcoming-heading" className="mt-10">
        <h2 id="upcoming-heading" className="jf-display mb-4 text-[1.75rem]">
          Acompanhamento
        </h2>
        <ul className="jf-surface divide-y divide-border/70 rounded-3xl">
          {UPCOMING.map(({ icon: Icon, title, text, phase }) => (
            <li key={title} className="flex items-start gap-4 px-5 py-4">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{title}</p>
                <p className="text-sm text-muted-foreground">{text}</p>
              </div>
              <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-[13px] font-medium leading-none text-primary">
                Fase {phase}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
