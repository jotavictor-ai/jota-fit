import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { ExternalLink, PlayCircle } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { BodyFigure } from '@/components/BodyMap'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { PillTabs, TabPanel } from '@/components/PillTabs'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { MUSCLE_LABELS, TRACKING } from '@/lib/catalog/muscles'
import { errorMessage } from '@/lib/errors'
import { formatSeconds, playableVideo } from '@/lib/program/model'
import { Scheme } from './display'
import { ExerciseHistory } from './ExerciseHistory'
import { isAlternateProgram, workoutPath } from '@/lib/program/alternates'
import { useActiveProgram, useLibrary, useProgram } from './queries'

const TABS = [
  { id: 'como', label: 'Como fazer' },
  { id: 'musculos', label: 'Músculos' },
  { id: 'historico', label: 'Histórico' },
]

function muscleList(list) {
  return list.map((muscle) => MUSCLE_LABELS[muscle] ?? muscle).join(', ')
}

function Steps({ exercise }) {
  const steps = exercise.steps ?? []
  if (!steps.length) {
    return <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">Este exercício não tem passo a passo escrito.</p>
  }
  const english = exercise.stepsLang === 'en'
  return (
    <>
      {english && <p className="mb-3 text-sm text-muted-foreground">O passo a passo deste exercício ainda está em inglês.</p>}
      <ol className="space-y-2.5" lang={english ? 'en' : undefined}>
        {steps.map((step, index) => (
          <li key={index} className="jf-surface flex gap-4 rounded-2xl p-4">
            <span className="jf-num grid size-9 shrink-0 place-items-center rounded-full bg-primary/[0.14] text-lg text-primary" aria-hidden="true">
              {index + 1}
            </span>
            <p className="pt-1 text-[15px] leading-relaxed text-secondary-foreground">{step}</p>
          </li>
        ))}
      </ol>
    </>
  )
}

function Muscles({ exercise }) {
  const { primary = [], secondary = [] } = exercise
  return (
    <div className="jf-surface rounded-3xl p-5">
      <div className="flex justify-center gap-8">
        {['anterior', 'posterior'].map((view) => (
          <figure key={view} className="flex flex-col items-center">
            <BodyFigure view={view} primary={primary} secondary={secondary} width={104} />
            <figcaption className="mt-2 text-sm text-muted-foreground">{view === 'anterior' ? 'Frente' : 'Costas'}</figcaption>
          </figure>
        ))}
      </div>
      <dl className="mt-6 space-y-4 border-t border-border/70 pt-5">
        <div>
          <dt className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="size-3 rounded-full bg-primary" aria-hidden="true" />
            Principal
          </dt>
          <dd className="mt-1 text-[15px]">{primary.length ? muscleList(primary) : 'Corpo inteiro (cardio)'}</dd>
        </div>
        {secondary.length > 0 && (
          <div>
            <dt className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="size-3 rounded-full bg-primary/40" aria-hidden="true" />
              Secundários
            </dt>
            <dd className="mt-1 text-[15px]">{muscleList(secondary)}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}

// O que o personal prescreveu para este exercício no programa (esquema, descanso, observação, vídeo).
function Prescription({ item, program }) {
  const video = playableVideo(item, program)
  return (
    <section aria-label="No seu treino" className="jf-surface mb-5 rounded-3xl p-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-muted-foreground">
        <Scheme item={item} className="text-[15px] [&>span:first-child]:text-[1.375rem]" />
        {item.restSec > 0 && <span className="text-[15px]">descanso {formatSeconds(item.restSec)}</span>}
      </div>
      {item.note && <p className="mt-3 text-[15px] text-secondary-foreground">{item.note}</p>}
      {video && (
        <Button asChild variant="secondary" className="mt-4 w-full">
          <a href={video} target="_blank" rel="noopener noreferrer">
            <PlayCircle />
            Ver vídeo
            <ExternalLink className="opacity-60" />
            <span className="sr-only">(abre fora do app)</span>
          </a>
        </Button>
      )}
    </section>
  )
}

export function ExercisePage() {
  const { exerciseId } = useParams()
  const [params] = useSearchParams()
  const { user } = useAuth()
  const [tab, setTab] = useState('como')
  const itemId = params.get('item')
  const dayId = params.get('dia')
  const alunoId = params.get('aluno')
  const skillId = params.get('skill')
  const library = useLibrary()
  const alternateId = !alunoId && isAlternateProgram(params.get('alternativo')) ? params.get('alternativo') : null
  const main = useActiveProgram(alunoId ?? user.uid, { enabled: Boolean(itemId) && !alternateId })
  const alternate = useProgram(user.uid, alternateId, { enabled: Boolean(itemId) })
  const active = alternateId ? alternate : main

  // Veio de uma progressão da árvore de skills: volta para a skill.
  let back = { to: '/treino/biblioteca', label: 'Biblioteca' }
  if (dayId) back = { to: alternateId ? workoutPath('dia', { dayId, programId: alternateId }) : `/treino/dia/${dayId}${alunoId ? `?aluno=${alunoId}` : ''}`, label: 'Dia' }
  else if (skillId && /^[a-z0-9-]{1,48}$/.test(skillId)) back = { to: `/skills/${skillId}?aba=progressoes`, label: 'Skill' }

  const program = active.data
  const item = itemId ? program?.days?.flatMap((day) => day.items).find((candidate) => candidate.id === itemId) : null
  // Do catálogo ou dos próprios; se for de outra pessoa (exercício próprio do personal), vale o snapshot do item.
  const fromLibrary = library.data?.byId.get(exerciseId)
  const exercise = fromLibrary ?? (item ? { id: exerciseId, ...item.ex, stepsLang: 'pt' } : null)

  if (library.isPending || (itemId && active.isPending)) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <LoadingLine>Abrindo exercício</LoadingLine>
      </>
    )
  }

  if (!exercise) {
    const error = library.error ?? active.error
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        {error ? (
          <ErrorBlock message={errorMessage(error)} onRetry={() => (library.isError ? library.refetch() : active.refetch())} />
        ) : (
          <>
            <h1 className="jf-display mt-4 text-[2.5rem]">Exercício não encontrado</h1>
            <p className="mt-2 text-muted-foreground">Ele saiu da biblioteca. Volte e escolha outro.</p>
          </>
        )}
      </>
    )
  }

  const meta = [exercise.group, exercise.equipment, TRACKING[exercise.tracking]].filter(Boolean)

  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>
      <header className="mb-5 mt-3">
        <h1 className="jf-display text-[2.5rem] leading-[0.95] [overflow-wrap:anywhere]">{exercise.name}</h1>
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Sobre o exercício">
          {meta.map((label) => (
            <li key={label} className="rounded-full bg-secondary px-3 py-1.5 text-[13px] font-medium text-secondary-foreground">
              {label}
            </li>
          ))}
        </ul>
        {exercise.nameEn && <p className="mt-3 text-sm text-muted-foreground">Em inglês: {exercise.nameEn}</p>}
      </header>

      {item && <Prescription item={item} program={program} />}

      <PillTabs tabs={TABS} value={tab} onChange={setTab} label="Detalhes do exercício" idPrefix="exercicio" className="jf-scroll-x -mx-5 px-5" />
      <TabPanel idPrefix="exercicio" id={tab} className="mt-4">
        {tab === 'como' && <Steps exercise={exercise} />}
        {tab === 'musculos' && <Muscles exercise={exercise} />}
        {tab === 'historico' && <ExerciseHistory ownerUid={alunoId ?? user.uid} exerciseId={exercise.id} tracking={exercise.tracking} mine={!alunoId} />}
      </TabPanel>
    </>
  )
}
