import { Link, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarRange, PencilLine, Pause, Play, Plus, UserMinus } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { BackLink } from '@/components/BackLink'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { InfoRow } from '@/components/InfoRow'
import { Spinner } from '@/components/StatusScreen'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { StudentDiet } from '@/features/food/StudentDiet'
import { DayCard } from '@/features/training/display'
import { useActiveProgram } from '@/features/training/queries'
import { getStudentLink, getStudentProfile, removeLink, setLinkStatus } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
import { toMillis } from '@/lib/invite-model'
import { dayMonth, firstName, plural } from '@/lib/utils'
import { keys } from './queries'

const UPCOMING = [{ icon: CalendarRange, title: 'Semana', text: 'Treinos feitos e dieta da semana, contra a meta.', phase: 5 }]

function BackToStudents() {
  return <BackLink to="/alunos">Alunos</BackLink>
}

// Programa ativo do aluno: os dias como o aluno vê, e o caminho para montar ou editar.
function StudentProgram({ alunoId, first, active }) {
  const { user } = useAuth()
  const query = useActiveProgram(alunoId, { enabled: active })
  const program = query.data

  let body
  if (!active) {
    body = (
      <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">
        Com o acompanhamento pausado, o programa fica fechado para você. Retome para ver e editar.
      </p>
    )
  } else if (query.isPending) body = <LoadingLine>Carregando o programa</LoadingLine>
  else if (query.isError) body = <ErrorBlock message={errorMessage(query.error)} onRetry={() => query.refetch()} />
  else if (!program) {
    body = (
      <div className="jf-surface rounded-3xl p-6">
        <p className="text-lg font-semibold">{first} ainda não tem programa</p>
        <p className="mt-1 max-w-[60ch] text-muted-foreground">Monte a semana em dias e escolha os exercícios na biblioteca.</p>
        <Button asChild className="mt-5">
          <Link to={`/treino/novo?aluno=${alunoId}`}>
            <Plus />
            Montar programa
          </Link>
        </Button>
      </div>
    )
  } else {
    const days = program.days ?? []
    let author = `montado por ${program.createdByName || 'outro personal'}`
    if (program.createdBy === user.uid) author = 'montado por você'
    else if (program.createdBy === alunoId) author = `montado por ${first}`
    body = (
      <>
        <p className="mb-3 text-muted-foreground">
          <span className="font-semibold text-foreground">{program.name}</span> · {author} · {plural(days.length, 'dia', 'dias')}
        </p>
        {days.length > 0 && (
          <ul className="grid gap-3">
            {days.map((day) => (
              <li key={day.id}>
                <DayCard day={day} to={`/treino/dia/${day.id}?aluno=${alunoId}`} />
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button asChild>
            <Link to={`/treino/editar/${program.id}?aluno=${alunoId}`}>
              <PencilLine />
              Editar
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link to={`/treino/novo?aluno=${alunoId}`}>
              <Plus />
              Novo programa
            </Link>
          </Button>
        </div>
      </>
    )
  }

  return (
    <section aria-labelledby="program-heading">
      <h2 id="program-heading" className="jf-display mb-4 text-[1.75rem]">
        Programa
      </h2>
      {body}
    </section>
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
        <BackToStudents />
        <LoadingLine>Abrindo aluno</LoadingLine>
      </>
    )
  }

  if (linkQuery.isError) {
    return (
      <>
        <BackToStudents />
        <ErrorBlock message={errorMessage(linkQuery.error)} onRetry={() => linkQuery.refetch()} />
      </>
    )
  }

  if (!link) {
    return (
      <>
        <BackToStudents />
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
      <BackToStudents />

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

      <StudentProgram alunoId={alunoId} first={first} active={active} />
      <StudentDiet alunoId={alunoId} first={first} active={active} />

      <h2 className="jf-display mb-4 mt-10 text-[1.75rem]">Dados</h2>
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
