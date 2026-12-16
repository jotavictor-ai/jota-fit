import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { StatusScreen } from '@/components/StatusScreen'
import { useAuth } from '@/features/auth/AuthProvider'
import { useBodyStats } from '@/features/food/queries'
import { useToday } from '@/features/food/shared'
import { useMyCoaches } from '@/features/students/queries'
import { useActiveProgram } from '@/features/training/queries'
import { errorMessage } from '@/lib/errors'
import { safeNext } from '@/lib/invite-model'
import { STEPS, answersFromIntake, buildIntake, clearDraft, firstOpenStep, introLines, readDraft, shouldRecordWeight } from '@/lib/intake/model'
import { firstName } from '@/lib/utils'
import { useIntakeActions } from './actions'
import { updateArrival } from './firstArrival'
import { Conversation } from './Conversation'
import { useIntake } from './queries'
import { StartingPoint } from './StartingPoint'

const EXITS = { '/': 'Ir para o Hoje', '/perfil': 'Voltar ao perfil' }
const BACKS = { '/': 'Hoje', '/perfil': 'Perfil' }

// Conversa até o fim e, depois, o "Seu ponto de partida". Já respondida: "Minha ficha" (o resumo editável).
// ?editar=<pergunta> abre só aquela, com "Salvar", e volta para o resumo (o "acabou de responder" continua).
function IntakeFlow({ uid, name, initialIntake, ctx, from, flash, needsTraining, editStep }) {
  const navigate = useNavigate()
  const location = useLocation()
  const today = useToday()
  const intake = useIntake(uid)
  const actions = useIntakeActions(uid)
  const [phase, setPhase] = useState(() => (initialIntake ? 'view' : 'questions'))
  const [draft] = useState(() => readDraft(globalThis.localStorage, uid) ?? {})
  const [weightStatus, setWeightStatus] = useState(null)
  const [savedStatus, setSavedStatus] = useState(null)
  const current = intake.data ?? initialIntake
  const exit = { label: EXITS[from] ?? 'Continuar', go: () => navigate(from, { replace: true }) }

  if (editStep && current) {
    // Volta para o resumo de onde veio (ou abre o resumo, se a edição foi aberta direto pelo endereço).
    const leave = () => (location.key !== 'default' ? navigate(-1) : navigate('/ficha', { replace: true }))
    return (
      <Conversation
        key={`editar-${editStep}`}
        uid={uid}
        mode="edit"
        initialAnswers={answersFromIntake(current)}
        initialStep={editStep}
        ctx={ctx}
        onCancel={leave}
        onFinish={async (answers) => {
          await actions.save(buildIntake(answers))
          leave()
        }}
      />
    )
  }

  if (phase === 'questions' || !current) {
    return (
      <Conversation
        uid={uid}
        initialAnswers={draft}
        initialStep={firstOpenStep(draft) ?? STEPS.at(-1)}
        intro={introLines({ name, coach: ctx.coach, flash, answers: draft })}
        ctx={ctx}
        onLater={() => {
          actions.markSeen()
          navigate(from, { replace: true })
        }}
        onFinish={async (answers) => {
          const built = buildIntake(answers)
          // Sem internet, a ficha fica na fila do aparelho: a tela diz e troca a frase quando ela subir.
          const saved = await actions.save(built, { onSynced: () => setSavedStatus('saved') })
          setSavedStatus((current) => current ?? saved)
          clearDraft(globalThis.localStorage, uid)
          actions.markSeen()
          updateArrival(uid, 'completed')
          setPhase('done')
          // Peso de partida no gráfico (só se faltar o de hoje): segue sozinho, a tela não espera.
          actions
            .recordWeight(built.weightKg, today, { onSynced: () => setWeightStatus('saved') })
            .then((status) => setWeightStatus((current) => (current === 'saved' ? current : status)), () => setWeightStatus('failed'))
        }}
      />
    )
  }

  return (
    <StartingPoint
      uid={uid}
      intake={current}
      fresh={phase === 'done'}
      coach={ctx.coach}
      needsTraining={needsTraining}
      weightStatus={weightStatus}
      savedStatus={savedStatus}
      exit={exit}
      back={phase === 'view' ? { to: from, label: BACKS[from] ?? 'Voltar' } : null}
    />
  )
}

// /ficha — a ficha do aluno. Abre sozinha para a conta nova (depois do nome) e logo depois do aceite do convite;
// fora isso, pelo card do Hoje e pelo Perfil ("Minha ficha").
export function IntakePage() {
  const { user, profile } = useAuth()
  const uid = user.uid
  useEffect(() => {
    if (profile?.isNew) updateArrival(uid, 'new-profile')
  }, [profile?.isNew, uid])
  const location = useLocation()
  const [params] = useSearchParams()
  const editStep = STEPS.includes(params.get('editar')) ? params.get('editar') : null
  const [from] = useState(() => {
    const next = safeNext(location.state?.from) ?? safeNext(params.get('next'))
    return next && !next.startsWith('/ficha') ? next : '/'
  })
  const [arrival] = useState(() => ({ flash: location.state?.flash ?? null, coach: location.state?.coach ?? '' }))
  const today = useToday()
  const intake = useIntake(uid)
  const body = useBodyStats(uid)
  const coaches = useMyCoaches()
  const program = useActiveProgram(uid)

  if (intake.isError && intake.data === undefined) {
    return <StatusScreen title="Não deu para abrir sua ficha" message={errorMessage(intake.error)} action="Tentar de novo" onAction={() => intake.refetch()} />
  }
  if ((intake.isPending && intake.fetchStatus !== 'idle') || (body.isPending && body.fetchStatus !== 'idle')) {
    return <StatusScreen loading title="Abrindo a ficha" />
  }

  const links = coaches.data ?? []
  const coachLink = links.find((link) => link.status === 'active') ?? links[0]
  const ctx = {
    coach: firstName(coachLink?.personalName) || arrival.coach,
    last: body.data?.last ?? null,
    weighedToday: !shouldRecordWeight(body.data, today),
  }

  return (
    <IntakeFlow
      uid={uid}
      name={firstName(profile?.name)}
      initialIntake={intake.data ?? null}
      ctx={ctx}
      from={from}
      flash={arrival.flash}
      needsTraining={coaches.isSuccess && links.length === 0 && program.isSuccess && !program.data}
      editStep={editStep}
    />
  )
}
