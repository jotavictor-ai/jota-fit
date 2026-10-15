import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, ClipboardList, LogOut, Pill, Smartphone, UserRoundX } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { InfoRow } from '@/components/InfoRow'
import { Spinner } from '@/components/StatusScreen'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { signOut } from '@/features/auth/actions'
import { useIntake } from '@/features/intake/queries'
import { keys, useMyCoaches, useStudents } from '@/features/students/queries'
import { useSupplements } from '@/features/supplements/queries'
import { removeLink } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
import { STEPS, readDraft, remainingSteps } from '@/lib/intake/model'
import { toMillis } from '@/lib/invite-model'
import { ROLES } from '@/lib/profile-model'
import { formatDayMonth } from '@/lib/training/dates'
import { cn, dayMonth, firstName } from '@/lib/utils'
import { InstallSheet } from './InstallSheet'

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
    <section aria-labelledby="coach-heading" className="mt-10">
      <h2 id="coach-heading" className="jf-display mb-4 text-[1.75rem]">
        Meu personal
      </h2>
      {body}
    </section>
  )
}

function ActiveStudentsRow() {
  const query = useStudents()
  let value = <Spinner className="ml-auto size-4" />
  if (query.isError) value = <span className="text-muted-foreground">Não carregou</span>
  else if (query.data) {
    value = <span className="jf-num text-lg">{query.data.filter((link) => link.status === 'active').length}</span>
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
function supplementsStatus(query) {
  if (query.isError) return 'Abre quando houver conexão'
  if (!query.data) return null
  const active = query.data.filter((item) => item.active).length
  const paused = query.data.length - active
  if (!query.data.length) return 'O que você toma, com o check do dia'
  return [active ? `${active} ${active === 1 ? 'ativo' : 'ativos'}` : null, paused ? `${paused} ${paused === 1 ? 'pausado' : 'pausados'}` : null].filter(Boolean).join(' · ')
}

// "Minha ficha" (com o estado dela), "Suplementos e remédios" e "Como instalar no celular".
function MoreSection({ uid }) {
  const intake = useIntake(uid)
  const supplements = useSupplements(uid)
  const [installing, setInstalling] = useState(false)
  const [left] = useState(() => remainingSteps(readDraft(globalThis.localStorage, uid) ?? {}))

  let status = <Spinner className="size-4" />
  if (intake.isError) status = 'Abre quando houver conexão'
  else if (intake.data) status = `Atualizada em ${dayMonth(intake.data.updatedAtMs) || 'hoje'}`
  else if (intake.isSuccess) status = left < STEPS.length ? `Em andamento: ${left === 1 ? 'falta 1 pergunta' : `faltam ${left} perguntas`}` : `Pendente: ${STEPS.length} perguntas rápidas`

  return (
    <>
      <ul className="jf-surface mt-4 divide-y divide-border/70 overflow-hidden rounded-3xl">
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
        <li>
          <Link to="/suplementos" state={{ from: '/perfil' }} className={ROW}>
            {rowIcon(Pill)}
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Suplementos e remédios</span>
              <span className="block text-[13px] text-muted-foreground">{supplementsStatus(supplements) ?? <Spinner className="size-4" />}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
        <li>
          <button type="button" className={ROW} onClick={() => setInstalling(true)}>
            {rowIcon(Smartphone)}
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Como instalar no celular</span>
              <span className="block text-[13px] text-muted-foreground">Android e iPhone, em 3 toques</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <InstallSheet open={installing} onClose={() => setInstalling(false)} />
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
      <header className="mb-8 mt-4 flex items-center gap-4">
        <Avatar
          name={profile?.name}
          email={user?.email}
          photoURL={profile?.photoURL ?? user?.photoURL}
          className="size-[4.5rem] text-xl"
        />
        <div className="min-w-0">
          <h1 className="jf-display truncate text-[2.5rem]">{profile?.name}</h1>
          <p className="truncate text-muted-foreground">{user?.email}</p>
        </div>
      </header>

      <div className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
        <dl className="divide-y divide-border/70">
          <InfoRow label="Nome">{profile?.name}</InfoRow>
          <InfoRow label="E-mail">{user?.email}</InfoRow>
          {/* Só o personal tem papel a mostrar: quem treina sozinho não é "aluno" de ninguém. */}
          {isPersonal && (
            <InfoRow label="Papel">
              <span className="inline-flex rounded-full bg-primary/15 px-2.5 py-1 text-sm font-semibold text-primary">{ROLES.personal}</span>
            </InfoRow>
          )}
        </dl>
        {isPersonal && <ActiveStudentsRow />}
      </div>

      <MoreSection uid={user.uid} />

      <MyCoachSection uid={user.uid} isPersonal={isPersonal} />

      <Button variant="danger" className="mt-10 w-full" onClick={handleSignOut} disabled={leaving}>
        {leaving ? <Spinner className="size-[18px] text-destructive" /> : <LogOut />}
        Sair
      </Button>
      <p className="mt-2 text-center text-sm text-muted-foreground">Sair apaga os dados guardados neste aparelho.</p>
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
