import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { BackLink } from '@/components/BackLink'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { getStudentLink } from '@/lib/coach'
import { errorMessage } from '@/lib/errors'
import { createDraft } from '@/lib/program/model'
import { newProgramId } from '@/lib/program/programs'
import { firstName } from '@/lib/utils'
import { ProgramEditor } from './ProgramEditor'
import { useActiveProgram, useHasCoach, useProgram } from './queries'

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

// /treino/novo e /treino/editar/:programId, com ?aluno=<uid> quando o personal monta para um aluno.
export function ProgramEditorPage() {
  const { programId: routeId } = useParams()
  const [params] = useSearchParams()
  const { user, profile, role } = useAuth()
  const uid = user.uid
  const alunoId = params.get('aluno')
  const owner = alunoId ?? uid
  const isNew = !routeId
  const [generatedId] = useState(() => newProgramId(owner))
  const programId = routeId ?? generatedId

  const existing = useProgram(owner, routeId, { enabled: !isNew })
  const active = useActiveProgram(owner, { enabled: isNew && !alunoId })
  const coaches = useHasCoach()
  const link = useQuery({
    queryKey: ['student', uid, alunoId],
    queryFn: () => getStudentLink(uid, alunoId),
    enabled: Boolean(alunoId) && role === 'personal',
  })

  const studentName = link.data?.alunoName
  const back = alunoId ? { to: `/alunos/${alunoId}`, label: firstName(studentName) || 'Aluno' } : { to: '/treino', label: 'Treino' }

  if (alunoId && role !== 'personal') {
    return <Notice back={{ to: '/treino', label: 'Treino' }} title="Só o personal edita" text="O programa de um aluno é montado pelo personal dele." />
  }

  const loading = (alunoId && link.isPending) || (!isNew && existing.isPending) || (isNew && !alunoId && (active.isPending || coaches.isPending))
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

  return (
    <ProgramEditor
      key={programId}
      ownerUid={owner}
      programId={programId}
      isNew={isNew}
      initial={initial}
      author={{ uid, name: profile.name }}
      title={isNew ? 'Novo programa' : 'Editar programa'}
      subtitle={alunoId ? `Para ${studentName}` : 'Seu treino'}
      back={back}
    />
  )
}
