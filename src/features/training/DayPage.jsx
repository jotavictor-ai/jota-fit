import { useMemo, useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { History, PencilLine, Play } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { ALTERNATES_PATH, isAlternateProgram, workoutPath } from '@/lib/program/alternates'
import { groupItemsByBlock, hasBlocks } from '@/lib/program/blocks'
import { daySummary, formatKg } from '@/lib/program/model'
import { usesDynamicBlocks } from '@/lib/plans/resolve'
import { MAP_GROUPS } from '@/lib/skills/groups'
import { usesLadderDay } from '@/lib/skills/ladder'
import { formatSet } from '@/lib/training/format'
import { topSet } from '@/lib/training/metrics'
import { loadProgression } from '@/lib/training/progression'
import { BlockCardHeader, DayHero, ExerciseItemRow } from './display'
import { useActiveProgram, useActiveSession, useExerciseStatsMany, useProgram } from './queries'
import { canStartWorkout, startDaySession, useDayPreview } from './session-start'

function lastLabel(stats, tracking) {
  const top = topSet(stats?.last?.sets)
  return top ? formatSet(top, tracking) : null
}

export function DayPage() {
  const { dayId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const starting = useRef(false)
  const [params] = useSearchParams()
  const { user } = useAuth()
  // Personal vendo o treino de um aluno: ?aluno=<uid> (as regras exigem vínculo ativo).
  const alunoId = params.get('aluno')
  const owner = alunoId ?? user.uid
  const alternateId = !alunoId && isAlternateProgram(params.get('alternativo')) ? params.get('alternativo') : null
  let back = alunoId ? { to: `/alunos/${alunoId}`, label: 'Aluno' } : { to: '/treino', label: 'Treino' }
  if (alternateId) back = { to: ALTERNATES_PATH, label: 'Treinos alternativos' }
  const main = useActiveProgram(owner, { enabled: !alternateId })
  const alternate = useProgram(owner, alternateId)
  const active = alternateId ? alternate : main
  const savedDay = active.data?.days?.find((item) => item.id === dayId)
  const { day, error: previewError, retry } = useDayPreview(owner, savedDay)
  const exerciseIds = useMemo(() => (day?.items ?? []).map((item) => item.exerciseId), [day])
  // "última: 40 kg × 10" em cada linha: 1 leitura por exercício, do cache.
  const stats = useExerciseStatsMany(owner, exerciseIds)
  const session = useActiveSession(user.uid, { enabled: !alunoId })
  const start = useMutation({
    mutationFn: () => startDaySession({ uid: owner, program: active.data, savedDay, queryClient }),
    onSettled: () => { starting.current = false },
  })

  if (active.isPending || (savedDay && !day && !previewError)) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <LoadingLine>Abrindo o dia</LoadingLine>
      </>
    )
  }

  if (active.isError || previewError) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <ErrorBlock message={errorMessage(active.error ?? previewError)} onRetry={active.isError ? active.refetch : retry} />
      </>
    )
  }

  const program = active.data

  if (!day) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <h1 className="jf-display mt-4 text-[2.5rem]">Dia não encontrado</h1>
        <p className="mt-2 text-muted-foreground">O programa mudou e esse dia não existe mais. Volte e escolha outro.</p>
      </>
    )
  }

  const summary = daySummary(day)
  const blocks = groupItemsByBlock(day.items)
  const usesDynamicDay = hasBlocks(savedDay?.items) ? usesDynamicBlocks(savedDay) : usesLadderDay(savedDay)
  const splitLabel = MAP_GROUPS.find(({ id }) => id === day.split)?.label
  const query = new URLSearchParams({ dia: day.id })
  if (alternateId) query.set('alternativo', alternateId)
  const sessionPath = workoutPath('sessao', { programId: program.id, dayId: day.id })
  if (alunoId) query.set('aluno', alunoId)

  const itemHref = (item) => (
    item.skillId
      ? `/skills/${item.skillId}${alunoId ? `?aluno=${alunoId}` : ''}`
      : `/treino/exercicio/${encodeURIComponent(item.exerciseId)}?${query}&item=${item.id}`
  )

  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>
      <header className="mb-5 mt-3">
        <h1 className="jf-display text-[2.75rem] leading-[0.95]">{day.name}</h1>
        <p className="mt-2 text-muted-foreground">
          {[splitLabel, day.focus, `${summary.exercises} ${summary.exercises === 1 ? 'exercício' : 'exercícios'}`, `~${summary.minutes} min`]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </header>

      <DayHero day={day} />

      {!blocks && day.ladderTrack && !day.openingSkillId && (
        <p className="mt-4 text-sm text-secondary-foreground">Você chegou ao fim desta trilha.</p>
      )}
      {day.items.length === 0 ? (
        <p className="jf-surface mt-4 rounded-3xl px-5 py-4 text-muted-foreground">Esse dia ainda não tem exercícios.</p>
      ) : blocks ? (
        <div className="mt-4 space-y-3" aria-label={`Blocos do ${day.name}`}>
          {blocks.map((group) => {
            const blockItems = group.entries.map((entry) => entry.item)
            return (
              <section key={group.id} aria-labelledby={`bloco-${group.id}`} className="jf-surface overflow-hidden rounded-3xl">
                <BlockCardHeader group={group} headingId={`bloco-${group.id}`} />
                {blockItems.length === 0 ? (
                  <p className="px-4 py-3.5 text-sm text-muted-foreground">
                    {group.id === 'skill' && day.ladderTrack && !day.openingSkillId
                      ? 'Você chegou ao fim desta trilha.'
                      : 'Nenhum exercício neste bloco.'}
                  </p>
                ) : (
                  <ol aria-label={`Exercícios de ${group.label}`} className="divide-y divide-border/70">
                    {blockItems.map((item, localIndex) => {
                      const up = loadProgression({
                        target: item,
                        lastSets: stats.byId[item.exerciseId]?.last?.sets,
                        tracking: item.ex.tracking,
                        block: item.block,
                      })
                      return (
                        <ExerciseItemRow
                          key={item.id}
                          items={blockItems}
                          index={localIndex}
                          to={itemHref(item)}
                          last={lastLabel(stats.byId[item.exerciseId], item.ex.tracking)}
                          hint={up ? `Sobe a carga · sugestão ${formatKg(up.nextWeightKg)}` : null}
                        />
                      )
                    })}
                  </ol>
                )}
              </section>
            )
          })}
        </div>
      ) : (
        <ol aria-label={`Exercícios do ${day.name}`} className="jf-surface mt-4 divide-y divide-border/70 overflow-hidden rounded-3xl">
          {day.items.map((item, index) => (
            <ExerciseItemRow
              key={item.id}
              items={day.items}
              index={index}
              to={itemHref(item)}
              last={lastLabel(stats.byId[item.exerciseId], item.ex.tracking)}
            />
          ))}
        </ol>
      )}

      <CtaBar>
        {start.isError && <ErrorLine>{errorMessage(start.error)}</ErrorLine>}
        {!alunoId && usesDynamicDay && session.isError && (
          <ErrorBlock message={errorMessage(session.error)} onRetry={session.refetch} />
        )}
        {alunoId ? (
          <Button asChild size="lg" className="h-14 w-full rounded-2xl text-base">
            <Link to={`/treino/editar/${program.id}?aluno=${alunoId}&dia=${day.id}`}>
              <PencilLine />
              Editar este dia
            </Link>
          </Button>
        ) : session.data?.dayId === day.id && session.data?.programId === program.id ? (
          <Button asChild size="lg" className="h-14 w-full rounded-2xl text-base">
            <Link to={sessionPath}>
              <History />
              Continuar treino
            </Link>
          </Button>
        ) : usesDynamicDay && !session.data ? (
          <Button size="lg" className="h-14 w-full rounded-2xl text-base"
            disabled={start.isPending || !day.items.length || !canStartWorkout(session, active, savedDay)}
            onClick={() => {
              if (starting.current) return
              starting.current = true
              start.mutate(undefined, { onSuccess: (result) => navigate(workoutPath('sessao', result)) })
            }}>
            <Play />
            {start.isPending ? 'Preparando as séries' : day.openingSkillId ? 'Começar pelo degrau' : 'Começar treino'}
          </Button>
        ) : (
          <Button asChild size="lg" className="h-14 w-full rounded-2xl text-base">
            <Link to={sessionPath} state={day.items.length ? { start: true } : null}>
              <Play />
              {day.openingSkillId ? 'Começar pelo degrau' : 'Começar treino'}
            </Link>
          </Button>
        )}
      </CtaBar>
    </>
  )
}
