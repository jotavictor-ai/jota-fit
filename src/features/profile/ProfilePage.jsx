import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BarChart3, ChevronRight, ClipboardList, LogOut, Smartphone, UserRoundX } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { ProgressRing } from '@/components/ProgressRing'
import { Spinner } from '@/components/StatusScreen'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { signOut } from '@/features/auth/actions'
import { useIntake } from '@/features/intake/queries'
import { useOwnSkills } from '@/features/skills/queries'
import { useTrainingStats } from '@/features/training/queries'
import { keys, useActiveStudentCount, useMyCoaches } from '@/features/students/queries'
import { removeLink } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
import { isExplorerOwner } from '@/lib/explorer/owner'
import { STEPS, readDraft, remainingSteps } from '@/lib/intake/model'
import { toMillis } from '@/lib/invite-model'
import { ROLES } from '@/lib/profile-model'
import { formatDayMonth } from '@/lib/training/dates'
import { cn, dayMonth, firstName } from '@/lib/utils'
import { DataExportCard } from './DataExportCard'
import { ProfileSocialCard } from '@/features/social/ProfileSocialCard'
import { PlanoCard } from '@/features/plano/PlanoCard'
import { InstallSheet } from './InstallSheet'
import { useAppInstalled } from './install'

const VERSION = import.meta.env.VITE_APP_VERSION ?? ''
const BUILD = import.meta.env.VITE_APP_BUILD ?? ''
const BUILT_AT = import.meta.env.VITE_APP_BUILT_AT ?? ''

function CoachRow({ link, uid }) {
  const queryClient = useQueryClient()
  const coach = firstName(link.personalName)
  const since = dayMonth(toMillis(link.createdAt))

  const mutation = useMutation({
    mutationFn: () => removeLink(link.personalUid, uid),
    onSuccess: () => {
      queryClient.setQueryData(keys.coaches(uid), (old) => old?.filter((item) => item.id !== link.id))
    },
  })

  return (
    <li className="px-5 py-4">
      <div className="flex items-center gap-3">
        <Avatar name={link.personalName} className="size-11" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{link.personalName}</p>
          {since && <p className="truncate text-sm text-muted-foreground">Desde {since}</p>}
        </div>
        {link.status === 'paused' && <StatusPill status="paused" />}
      </div>
      <ConfirmAction
        size="sm"
        className="mt-3 w-full"
        panelClassName="mt-3"
        icon={UserRoundX}
        label="Sair do acompanhamento"
        message={`Sair do acompanhamento? ${coach} deixa de ver seus treinos e sua alimentação. Para voltar, só com um convite novo.`}
        confirmLabel="Sair"
        pending={mutation.isPending}
        onConfirm={() => mutation.mutate()}
      />
      {mutation.isError && (
        <div className="mt-2">
          <ErrorLine>{errorMessage(mutation.error)}</ErrorLine>
        </div>
      )}
    </li>
  )
}

function MyCoachSection({ uid, isPersonal }) {
  const query = useMyCoaches()

  // Personal que não treina com ninguém não precisa desta seção.
  if (isPersonal && !query.data?.length) return null

  let body
  if (query.isPending) body = <LoadingLine>Carregando</LoadingLine>
  else if (query.isError) body = <ErrorBlock message={errorMessage(query.error)} onRetry={() => query.refetch()} />
  else if (query.data.length === 0) {
    body = (
      <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">
        Você treina por conta própria. Se um personal te mandar um convite, é só abrir o link e aceitar.
      </p>
    )
  } else {
    body = (
      <ul className="jf-surface divide-y divide-border/70 rounded-3xl">
        {query.data.map((link) => (
          <CoachRow key={link.id} link={link} uid={uid} />
        ))}
      </ul>
    )
  }

  return (
    <section aria-labelledby="coach-heading" className="mt-8">
      <h2 id="coach-heading" className="jf-display mb-4 text-[1.75rem]">
        Meu personal
      </h2>
      {body}
    </section>
  )
}

function ActiveStudentsRow() {
  const query = useActiveStudentCount()
  let value = <Spinner className="ml-auto size-4" />
  if (query.isError) value = <span className="text-muted-foreground">Não carregou</span>
  else if (query.data !== undefined) {
    value = <span className="jf-num text-lg">{query.data}</span>
  }
  return (
    <Link
      to="/alunos"
      className="flex min-h-14 items-center justify-between gap-4 px-5 py-3 transition-colors duration-150 ease-out hover:bg-secondary/50 focus-visible:-outline-offset-2"
    >
      <span className="text-sm text-muted-foreground">Alunos ativos</span>
      <span className="flex items-center gap-2">
        {value}
        <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
      </span>
    </Link>
  )
}

const ROW = 'flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left transition-colors duration-150 ease-out hover:bg-secondary/50 focus-visible:-outline-offset-2'

function rowIcon(Icon) {
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-primary">
      <Icon className="size-[18px]" strokeWidth={2} aria-hidden="true" />
    </span>
  )
}

// "3 ativos · 1 pausado", ou o convite quando não há nenhum.
// "Minha ficha" (com o estado dela) e "Como instalar no celular". Suplementos e remédios moraram aqui; agora ficam na Nutrição.
function MoreSection({ uid, showExplorerPanel }) {
  const intake = useIntake(uid)
  const [installing, setInstalling] = useState(false)
  const [left] = useState(() => remainingSteps(readDraft(globalThis.localStorage, uid) ?? {}))

  let status = <Spinner className="size-4" />
  if (intake.isError) status = 'Abre quando houver conexão'
  else if (intake.data) status = `Atualizada em ${dayMonth(intake.data.updatedAtMs) || 'hoje'}`
  else if (intake.isSuccess) status = left < STEPS.length ? `Em andamento: ${left === 1 ? 'falta 1 pergunta' : `faltam ${left} perguntas`}` : `Pendente: ${STEPS.length} perguntas rápidas`

  return (
    <>
      <h2 className="jf-display mb-4 mt-8 text-[1.75rem]">Ajustes</h2>
      <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
        <li>
          <Link to="/ficha" state={{ from: '/perfil' }} className={ROW}>
            {rowIcon(ClipboardList)}
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Minha ficha</span>
              <span className={cn('block text-[13px]', intake.isSuccess && !intake.data ? 'text-primary' : 'text-muted-foreground')}>{status}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
        {showExplorerPanel && (
          <li>
            <Link to="/painel" className={ROW}>
              {rowIcon(BarChart3)}
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Painel do mapa da calistenia</span>
                <span className="block text-[13px] text-muted-foreground">Visitas, cliques, testes e contas novas</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        )}
        <li hidden={useAppInstalled()}>
          <button type="button" className={ROW} onClick={() => setInstalling(true)}>
            {rowIcon(Smartphone)}
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Como instalar no celular</span>
              <span className="block text-[13px] text-muted-foreground">Instruções para Android e iPhone</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <InstallSheet open={installing} onClose={() => setInstalling(false)} />
    </>
  )
}

function ProfileProgress({ uid }) {
  const skills = useOwnSkills()
  const stats = useTrainingStats(uid)
  const level = skills.view?.summary
  const sessions = stats.data?.totalSessions ?? (stats.isSuccess ? 0 : null)

  return (
    <>
      <div className="mt-5 grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] border-t border-border pt-4">
        <Link to="/skills" className="flex min-h-14 items-center gap-3 rounded-xl pr-2">
          {level ? (
            <>
              <ProgressRing value={level.ratio} size={48} stroke={4} label={`Nível ${level.level}, ${level.inLevel} de ${level.needed} XP para o próximo nível`}>
                <span className="jf-num text-xl">{level.level}</span>
              </ProgressRing>
              <span>
                <span className="block text-sm text-muted-foreground">Nível {level.level}</span>
                <span className="jf-num text-3xl leading-none">{level.xp} <span className="text-lg">XP</span></span>
              </span>
            </>
          ) : <span className="text-sm text-muted-foreground">{skills.error ? 'Nível indisponível' : 'Carregando nível'}</span>}
        </Link>
        <Link to="/treino/historico" className="flex min-h-14 flex-col justify-center border-l border-border pl-4">
          <span className="text-sm text-muted-foreground">Treinos feitos</span>
          {sessions != null ? <span className="jf-num text-3xl leading-none">{sessions}</span> :
            <span className="mt-1 text-sm">{stats.isError || stats.fetchStatus === 'paused' ? 'Indisponível' : 'Carregando'}</span>}
        </Link>
      </div>
      {skills.error && <ErrorBlock message={errorMessage(skills.error)} onRetry={skills.refetch} />}
      {stats.isError && <ErrorBlock message={errorMessage(stats.error)} onRetry={() => stats.refetch()} />}
    </>
  )
}

export function ProfilePage() {
  const { user, profile, role } = useAuth()
  const queryClient = useQueryClient()
  const [leaving, setLeaving] = useState(false)
  const [leaveError, setLeaveError] = useState(null)

  async function handleSignOut() {
    setLeaving(true)
    setLeaveError(null)
    try {
      // Recarrega em /entrar no fim: não volta daqui com sucesso.
      await signOut(queryClient)
    } catch (err) {
      setLeaveError(errorMessage(err))
      setLeaving(false)
    }
  }

  const isPersonal = role === 'personal'

  return (
    <>
      <header className="jf-surface mt-4 rounded-3xl p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <Avatar
            name={profile?.name}
            email={user?.email}
            photoURL={profile?.photoURL ?? user?.photoURL}
            className="size-16 bg-primary/15 text-xl text-primary"
          />
          <div className="min-w-0">
            <h1 className="jf-display break-words text-[2.5rem]">{profile?.name}</h1>
            <p className="mt-1 break-all text-sm text-muted-foreground">{user?.email}</p>
            {isPersonal && <p className="mt-1 text-sm font-semibold text-primary">{ROLES.personal}</p>}
          </div>
        </div>
        <ProfileProgress uid={user.uid} />
      </header>

      {isPersonal && (
        <section className="mt-8">
          <h2 className="jf-display mb-4 text-[1.75rem]">Meus alunos</h2>
          <div className="jf-surface overflow-hidden rounded-3xl"><ActiveStudentsRow /></div>
        </section>
      )}
      <ProfileSocialCard uid={user.uid} />
      <PlanoCard uid={user.uid} />
      <MoreSection uid={user.uid} showExplorerPanel={isExplorerOwner(user)} />

      <MyCoachSection uid={user.uid} isPersonal={isPersonal} />
      <DataExportCard key={user.uid} uid={user.uid} />

      <Button variant="danger" className="mt-10 w-full" onClick={handleSignOut} disabled={leaving}>
        {leaving ? <Spinner className="size-[18px] text-destructive" /> : <LogOut />}
        Sair
      </Button>
      <p className="mt-2 text-center text-sm text-muted-foreground">Ao sair, tentamos apagar os dados guardados neste aparelho. Se não conseguirmos, você verá um aviso na entrada.</p>
      {leaveError && (
        <div className="mt-3">
          <ErrorLine>{leaveError}</ErrorLine>
        </div>
      )}
      <p className="jf-tabular mt-10 text-center text-[13px] text-muted-foreground">
        Jota Fit {VERSION}
        {BUILD && ` (${BUILD}${BUILT_AT ? `, ${formatDayMonth(BUILT_AT)}` : ''})`}
      </p>
    </>
  )
}
