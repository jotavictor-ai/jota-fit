import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PencilLine, Pause, Play, Plus, UserMinus } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { BackLink } from '@/components/BackLink'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { InfoRow } from '@/components/InfoRow'
import { PillTabs, TabPanel } from '@/components/PillTabs'
import { Spinner } from '@/components/StatusScreen'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { useToday } from '@/features/food/shared'
import { StudentDiet } from '@/features/food/StudentDiet'
import { StudentIntake } from '@/features/intake/StudentIntake'
import { useReportData } from '@/features/progress/queries'
import { PeriodControl, ReportPanel } from '@/features/progress/ReportsView'
import { CoverageNote } from '@/features/progress/TrainingReport'
import { StudentSkills } from '@/features/skills/StudentSkills'
import { StudentSupplements } from '@/features/supplements/StudentSupplements'
import { DayCard } from '@/features/training/display'
import { useActiveProgram } from '@/features/training/queries'
import { getStudentLink, getStudentProfile, removeLink, setLinkStatus } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
import { toMillis } from '@/lib/invite-model'
import { studentSummary } from '@/lib/reports/panel'
import { isPeriod, periodLabel, periodOf } from '@/lib/reports/training'
import { localDateKey } from '@/lib/training/dates'
import { dayMonth, firstName, plural } from '@/lib/utils'
import { keys } from './queries'
import { MissingPill, StudentWeek } from './StudentCard'

const TABS = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'treino', label: 'Treino' },
  { id: 'dieta', label: 'Dieta' },
  { id: 'corpo', label: 'Corpo' },
  { id: 'skills', label: 'Skills' },
]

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
          <ul className="grid grid-cols-1 gap-3">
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

// A semana do aluno (o mesmo card do painel, com o último treino e o alerta de quem sumiu).
function WeekSection({ link, data, today }) {
  const since = toMillis(link.createdAt)
  const training = data.training.isSuccess ? data.training.data : undefined
  const card = {
    ...studentSummary({ link, sinceDate: since == null ? null : localDateKey(since), training, nutrition: data.nutrition.isSuccess ? data.nutrition.data : undefined, today }),
    loading: data.training.isPending || data.nutrition.isPending,
  }
  let last = 'Nenhum treino ainda'
  if (!card.known) last = card.loading ? 'Carregando a semana' : 'Sem conexão para ver os treinos'
  else if (card.last) last = `${card.last.ago === 0 ? 'Hoje' : card.last.ago === 1 ? 'Ontem' : `Há ${card.last.ago} dias`} · ${card.last.dayName}`
  return (
    <section aria-labelledby="semana-aluno" className="mb-10">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="semana-aluno" className="jf-display text-[1.75rem]">
          Esta semana
        </h2>
        <p className="text-[13px] text-muted-foreground">{periodLabel(periodOf('semana', today))}</p>
      </div>
      <div className="jf-surface rounded-3xl p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0">
            <span className="block text-[12px] text-muted-foreground">Último treino</span>
            <span className={card.missing ? 'font-semibold text-destructive' : 'font-semibold'}>{last}</span>
          </p>
          <MissingPill card={card} />
        </div>
        <StudentWeek card={card} className="mt-4 border-t border-border/70 pt-4" />
      </div>
      {training && data.reports.isSuccess && <CoverageNote reports={data.reports.data} training={training} className="mt-3" />}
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
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((item) => item.id === params.get('aba')) ? params.get('aba') : 'resumo'
  const periodId = isPeriod(params.get('periodo')) ? params.get('periodo') : 'semana'
  const period = periodOf(periodId, today)
  // Relatórios do aluno: os mesmos resumos que ele lê (as regras abrem para o personal com vínculo ativo).
  const data = useReportData(alunoId, { enabled: active })

  function update(next) {
    const merged = { aba: tab, periodo: periodId, ...next }
    setParams(merged.aba === 'resumo' && merged.periodo === 'semana' ? {} : merged, { replace: true, preventScrollReset: true })
  }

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

  const summary = (
    <>
      {active && <WeekSection link={link} data={data} today={today} />}
      {active && <StudentIntake alunoId={alunoId} first={first} />}
      <StudentProgram alunoId={alunoId} first={first} active={active} />
      <StudentDiet alunoId={alunoId} first={first} active={active} />
      {active && <StudentSupplements alunoId={alunoId} first={first} today={today} />}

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
    </>
  )

  return (
    <>
      <BackToStudents />

      <header className="mb-6 mt-4 flex items-center gap-4">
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

      {active ? (
        <>
          <PillTabs tabs={TABS} value={tab} onChange={(id) => update({ aba: id })} label={`Acompanhamento de ${first}`} idPrefix="aluno" className="mb-6" fill />
          <TabPanel idPrefix="aluno" id={tab}>
            {tab === 'resumo' ? (
              summary
            ) : tab === 'skills' ? (
              <StudentSkills alunoId={alunoId} first={first} />
            ) : (
              <>
                <PeriodControl periodId={periodId} onPeriod={(id) => update({ periodo: id })} period={period} tab={tab} data={data} />
                <div className="mt-3">
                  <ReportPanel tab={tab} data={data} period={period} today={today} own={false} alunoId={alunoId} muscles={tab === 'treino'} />
                </div>
              </>
            )}
          </TabPanel>
        </>
      ) : (
        summary
      )}
    </>
  )
}
