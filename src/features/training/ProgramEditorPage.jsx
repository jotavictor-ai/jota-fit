import { useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { BackLink } from '@/components/BackLink'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { getStudentLink } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
import { ALTERNATES_PATH, alternatePreset, isAlternateProgram, newAlternateProgramId, UPPER_PRESET, UPPER_PRESET_PROGRAM_ID } from '@/lib/program/alternates'
import { createDraft, includeExercise } from '@/lib/program/model'
import { newProgramId } from '@/lib/program/programs'
import { firstName } from '@/lib/utils'
import { ProgramEditor } from './ProgramEditor'
import { useActiveProgram, useHasCoach, useLibrary, useProgram } from './queries'

function Notice({ back, title, text, action }) {
  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>
      <h1 className="jf-display mt-4 text-[2.5rem] leading-[0.95]">{title}</h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">{text}</p>
      {action && <div className="mt-6">{action}</div>}
    </>
  )
}

// O exercício que veio de "Adicionar ao meu treino" (árvore de skills) no dia pedido: { days, dayId, text }.
function includedStart(initial, exercise, dayId) {
  const { days, dayId: target, result } = includeExercise(initial.days, exercise, dayId)
  const dayName = days.find((day) => day.id === target)?.name ?? 'dia'
  if (result === 'already') return { days, dayId: target, text: `${exercise.name} já está no ${dayName}.` }
  if (result === 'full') return { days, dayId: target, text: `O ${dayName} já tem o máximo de exercícios. Tire um para incluir ${exercise.name}.` }
  return { days, dayId: target, text: `${exercise.name} entrou no fim do ${dayName}. Ajuste as séries e salve.` }
}

// /treino/novo e /treino/editar/:programId, com ?aluno=<uid> quando o personal monta para um aluno e
// ?incluir=<exercício>&dia=<dia> quando vem de "Adicionar ao meu treino" (a skill que treina para ele).
export function ProgramEditorPage() {
  const { programId: routeId } = useParams()
  const [params] = useSearchParams()
  const location = useLocation()
  const { user, profile, role } = useAuth()
  const uid = user.uid
  const alunoId = params.get('aluno')
  const owner = alunoId ?? uid
  const isNew = !routeId
  const alternate = !alunoId && (isNew ? params.get('alternativo') === 'novo' : isAlternateProgram(routeId))
  const wantsPreset = alternate && isNew && params.get('modelo') === UPPER_PRESET
  const [generatedId] = useState(() => {
    if (wantsPreset) return UPPER_PRESET_PROGRAM_ID
    const id = newProgramId(owner)
    return alternate ? newAlternateProgramId(id) : id
  })
  const programId = routeId ?? generatedId
  const include = alunoId ? null : params.get('incluir')
  const library = useLibrary()
  // De onde veio (a skill): o voltar leva para lá, mesmo depois da primeira gravação trocar o endereço.
  const [from] = useState(() => (location.state?.from?.startsWith('/skills/') ? location.state.from : null))

  const existing = useProgram(owner, routeId, { enabled: !isNew })
  const registeredPreset = useProgram(owner, UPPER_PRESET_PROGRAM_ID, { enabled: wantsPreset })
  const active = useActiveProgram(owner, { enabled: isNew && !alunoId && !alternate })
  const coaches = useHasCoach()
  const link = useQuery({
    queryKey: ['student', uid, alunoId],
    queryFn: () => getStudentLink(uid, alunoId),
    enabled: Boolean(alunoId) && role === 'personal',
  })

  const studentName = link.data?.alunoName
  let back = alunoId ? { to: `/alunos/${alunoId}`, label: firstName(studentName) || 'Aluno' } : { to: '/treino', label: 'Treino' }
  if (alternate) back = { to: ALTERNATES_PATH, label: 'Treinos alternativos' }
  if (from && !alternate) back = { to: from, label: 'Skill' }

  if (alunoId && role !== 'personal') {
    return <Notice back={{ to: '/treino', label: 'Treino' }} title="Só o personal edita" text="O programa de um aluno é montado pelo personal dele." />
  }

  const newOwnProgram = isNew && !alunoId && !alternate
  const required = [
    alunoId && link, !isNew && existing, newOwnProgram && active, newOwnProgram && coaches,
    (include || wantsPreset) && library, wantsPreset && registeredPreset,
  ].filter(Boolean)
  const failed = required.find((source) => source.isError && (source !== library || !source.data))
  if (failed) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <ErrorBlock message={errorMessage(failed.error)} onRetry={() => failed.refetch()} />
      </>
    )
  }

  if (required.some((source) => source.isPending)) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <LoadingLine>Abrindo o editor</LoadingLine>
      </>
    )
  }

  if (alunoId && !link.data) {
    return <Notice back={{ to: '/alunos', label: 'Alunos' }} title="Aluno não encontrado" text="Esse aluno não está mais na sua lista." />
  }

  if (alunoId && link.data.status !== 'active') {
    return (
      <Notice
        back={back}
        title="Acompanhamento pausado"
        text={`Para editar o programa de ${firstName(studentName)}, retome o acompanhamento.`}
      />
    )
  }

  if (!isNew && !existing.data) {
    return <Notice back={back} title="Programa não encontrado" text="Ele foi apagado ou o link está errado." />
  }

  const program = existing.data
  if (!alunoId && program && program.createdBy !== uid) {
    return (
      <Notice
        back={back}
        title="Quem montou edita"
        text={`Esse programa foi montado por ${program.createdByName || 'seu personal'}. Para mudar algo, fale com quem montou.`}
      />
    )
  }

  // Treino ativo montado pelo personal atual: o aluno não troca por conta própria.
  const current = active.data
  if (isNew && !alunoId && !alternate && current && current.createdBy !== uid && coaches.links.some((item) => item.personalUid === current.createdBy)) {
    return (
      <Notice
        back={back}
        title="Seu treino é do seu personal"
        text={`O treino ativo foi montado por ${current.createdByName || 'seu personal'}. Para trocar, fale com quem montou.`}
        action={
          <Button asChild variant="secondary">
            <Link to="/treino">Ver meu treino</Link>
          </Button>
        }
      />
    )
  }

  if (wantsPreset && registeredPreset.data) {
    return <Notice back={back} title="Modelo já salvo" text="O treino Superiores completo já está na sua biblioteca pessoal." action={<Button asChild variant="secondary"><Link to={'/treino/editar/' + UPPER_PRESET_PROGRAM_ID}>Editar treino</Link></Button>} />
  }
  const preset = wantsPreset ? alternatePreset(library.data) : null
  if (wantsPreset && !preset) {
    return <Notice back={back} title="Modelo indisponível" text="O exercício de HSPU em déficit com carga não foi encontrado na sua biblioteca. Você ainda pode montar um treino alternativo manualmente." action={<Button asChild variant="secondary"><Link to="/treino/novo?alternativo=novo">Montar manualmente</Link></Button>} />
  }
  const initial = program
    ? { name: program.name, goal: program.goal ?? '', ...(program.plan && { plan: program.plan }), days: program.days ?? [] }
    : preset ?? createDraft()
  const exercise = include ? library.data?.byId.get(include) : null
  const start = exercise ? includedStart(initial, exercise, params.get('dia')) : null

  return (
    <>
      {library.ownError && library.data && (
        <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary/60 px-4 py-2 text-sm text-secondary-foreground">
          <span>Não consegui atualizar seus exercícios. Exibindo os já carregados.</span>
          <Button variant="ghost" size="sm" onClick={() => library.refetch()}>Tentar de novo</Button>
        </div>
      )}
      <ProgramEditor
      key={programId}
      ownerUid={owner}
      programId={programId}
      isNew={isNew}
      initial={initial}
      alternate={alternate}
      readyToSave={Boolean(preset)}
      start={start}
      author={{ uid, name: profile.name }}
      title={alternate ? (isNew ? 'Novo treino alternativo' : 'Editar treino alternativo') : (isNew ? 'Novo programa' : 'Editar programa')}
      subtitle={alunoId ? `Para ${studentName}` : 'Seu treino'}
      back={back}
      />
    </>
  )
}
