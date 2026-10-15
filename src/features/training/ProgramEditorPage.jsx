import { useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { BackLink } from '@/components/BackLink'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { getStudentLink } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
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
  const [generatedId] = useState(() => newProgramId(owner))
  const programId = routeId ?? generatedId
  const include = alunoId ? null : params.get('incluir')
  const library = useLibrary()
  // De onde veio (a skill): o voltar leva para lá, mesmo depois da primeira gravação trocar o endereço.
  const [from] = useState(() => (location.state?.from?.startsWith('/skills/') ? location.state.from : null))

  const existing = useProgram(owner, routeId, { enabled: !isNew })
  const active = useActiveProgram(owner, { enabled: isNew && !alunoId })
  const coaches = useHasCoach()
  const link = useQuery({
    queryKey: ['student', uid, alunoId],
    queryFn: () => getStudentLink(uid, alunoId),
    enabled: Boolean(alunoId) && role === 'personal',
  })

  const studentName = link.data?.alunoName
  let back = alunoId ? { to: `/alunos/${alunoId}`, label: firstName(studentName) || 'Aluno' } : { to: '/treino', label: 'Treino' }
  if (from) back = { to: from, label: 'Skill' }

  if (alunoId && role !== 'personal') {
    return <Notice back={{ to: '/treino', label: 'Treino' }} title="Só o personal edita" text="O programa de um aluno é montado pelo personal dele." />
  }

  const loading =
    (alunoId && link.isPending) || (!isNew && existing.isPending) || (isNew && !alunoId && (active.isPending || coaches.isPending)) || (include && library.isPending)
  if (loading) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <LoadingLine>Abrindo o editor</LoadingLine>
      </>
    )
  }

  const failed = link.error ?? existing.error ?? active.error
  if (failed) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <ErrorBlock message={errorMessage(failed)} onRetry={() => (existing.isError ? existing.refetch() : active.isError ? active.refetch() : link.refetch())} />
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
  if (isNew && !alunoId && current && current.createdBy !== uid && coaches.links.some((item) => item.personalUid === current.createdBy)) {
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

  const initial = program ? { name: program.name, goal: program.goal ?? '', days: program.days ?? [] } : createDraft()
  const exercise = include ? library.data?.byId.get(include) : null
  const start = exercise ? includedStart(initial, exercise, params.get('dia')) : null

  return (
    <ProgramEditor
      key={programId}
      ownerUid={owner}
      programId={programId}
      isNew={isNew}
      initial={initial}
      start={start}
      author={{ uid, name: profile.name }}
      title={isNew ? 'Novo programa' : 'Editar programa'}
      subtitle={alunoId ? `Para ${studentName}` : 'Seu treino'}
      back={back}
    />
  )
}
