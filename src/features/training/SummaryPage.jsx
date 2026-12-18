import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownRight, ArrowUpRight, Check, CircleCheck, Minus, PencilLine, Trash2, Trophy } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { BodyPair } from '@/components/BodyMap'
import { ConfirmAction } from '@/components/ConfirmAction'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { ProgressStoryButton } from '@/features/progress/ProgressStoryButton'
import { workoutStory } from '@/features/progress/storyData'
import { MUSCLE_LABELS } from '@/lib/catalog/muscles'
import { errorMessage } from '@/lib/errors'
import { workoutPath } from '@/lib/program/alternates'
import { formatDayMonth, formatLongDate } from '@/lib/training/dates'
import { formatDuration, formatPercent, formatRecordBefore, formatRecordValue, formatSet, formatVolume } from '@/lib/training/format'
import { PR_LABELS } from '@/lib/training/records'
import { compareWithPrevious, secondaryMuscles, sessionHighlight } from '@/lib/training/session'
import { deleteWorkout } from '@/lib/training/service'
import { settleWrite } from '@/lib/writes'
import { cn, plural } from '@/lib/utils'
import { trainingKeys, useSession } from './queries'
import { reconcileLateSessionWrite } from './late-write'
import { PrBadge } from './session/SetList'
import { PublishWorkoutCard } from '@/features/social/PublishWorkoutCard'

function Stat({ value, unit, label }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="mt-1.5 text-[13px] text-muted-foreground">{label}</dt>
      <dd className="flex items-baseline gap-1">
        <span className="jf-num text-[2.25rem] leading-none text-foreground">{value}</span>
        {unit && <span className="text-[15px] text-muted-foreground">{unit}</span>}
      </dd>
    </div>
  )
}

// Volume e duração em número + seta e %, contra a última vez desse mesmo dia. Séries vão na diferença
// ("+14"): em contagem pequena o % explode ("1 → 15" viraria +1.400%).
function CompareRow({ label, delta, format, goodWhenUp, percent = true }) {
  if (!delta) return null
  const Icon = delta.diff > 0 ? ArrowUpRight : delta.diff < 0 ? ArrowDownRight : Minus
  const good = goodWhenUp && delta.diff > 0
  const diffText = delta.diff === 0 ? 'igual' : `${delta.diff > 0 ? '+' : '−'}${format(Math.abs(delta.diff))}`
  const showPercent = percent && delta.pct != null && delta.diff !== 0
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <span className="text-[15px] text-secondary-foreground">{label}</span>
      <span className="flex items-center gap-2 text-right">
        <span className="text-[13px] text-muted-foreground">
          {format(delta.before)} → <span className="text-foreground">{format(delta.now)}</span>
        </span>
        <span
          className={cn(
            'inline-flex h-7 items-center gap-0.5 rounded-full px-2 text-[13px] font-semibold',
            good ? 'bg-accent/[0.14] text-accent' : 'bg-secondary text-secondary-foreground',
          )}
        >
          <Icon className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
          {showPercent ? formatPercent(delta.pct) : diffText}
          {showPercent && <span className="sr-only"> ({diffText})</span>}
        </span>
      </span>
    </li>
  )
}

// Um exercício por linha, com os recordes dele (carga, 1RM, volume...), na ordem do treino.
function recordsByExercise(prs) {
  const groups = new Map()
  for (const record of prs) {
    if (!groups.has(record.exerciseId)) groups.set(record.exerciseId, { exerciseId: record.exerciseId, records: [] })
    groups.get(record.exerciseId).records.push(record)
  }
  return [...groups.values()]
}

function Highlight({ highlight }) {
  if (!highlight) return null
  if (highlight.type === 'record') {
    const { record } = highlight
    const before = formatRecordBefore(record)
    return (
      <p className="text-[15px] leading-relaxed text-secondary-foreground">
        <span className="font-semibold text-foreground">{highlight.name}</span>: recorde de {PR_LABELS[record.kind].toLowerCase()} com{' '}
        <span className="jf-num text-[17px] text-primary">{formatRecordValue(record)}</span>
        {before ? ` (antes ${before})` : ''}.
      </p>
    )
  }
  return (
    <p className="text-[15px] leading-relaxed text-secondary-foreground">
      <span className="font-semibold text-foreground">{highlight.name}</span> foi o exercício de mais volume:{' '}
      <span className="jf-num text-[17px] text-foreground">{formatVolume(highlight.volumeKg)}</span>.
    </p>
  )
}

// /treino/resumo/:sessionId — padrão Fitfolio: números da sessão, comparação, recordes, músculos e destaque.
export function SummaryPage() {
  const { sessionId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const uid = user.uid
  const fresh = Boolean(location.state?.fresh)
  const query = useSession(uid, sessionId)
  const { data: writeStatus } = useQuery({ queryKey: trainingKeys.writeStatus(uid, sessionId), queryFn: () => null, enabled: false })
  const queued = Boolean(location.state?.queued) && writeStatus !== 'saved' && writeStatus !== 'rejected'

  const remove = useMutation({
    mutationFn: async (session) => {
      const result = await deleteWorkout(uid, session)
      const previous = {
        training: queryClient.getQueryData(trainingKeys.stats(uid)),
        reports: queryClient.getQueryData(trainingKeys.reports(uid)),
        exercises: Object.fromEntries(Object.keys(result.exerciseStats).map((id) => [id, queryClient.getQueryData(trainingKeys.exerciseStats(uid, id))])),
      }
      const optimistic = { training: result.trainingStats ?? undefined, reports: result.reportsStats ?? undefined, exercises: result.exerciseStats }
      await settleWrite(result.commit, {
        ms: 1500,
        onLateError: (error) => reconcileLateSessionWrite({ queryClient, uid, sessionId: session.id, operation: 'delete', before: session, previous, optimistic, error }),
      })
      return result
    },
    onSuccess: (result) => {
      queryClient.removeQueries({ queryKey: trainingKeys.session(uid, sessionId) })
      if (result.trainingStats) queryClient.setQueryData(trainingKeys.stats(uid), result.trainingStats)
      if (result.reportsStats) queryClient.setQueryData(trainingKeys.reports(uid), result.reportsStats)
      for (const [exerciseId, stats] of Object.entries(result.exerciseStats)) {
        queryClient.setQueryData(trainingKeys.exerciseStats(uid, exerciseId), stats)
      }
      queryClient.invalidateQueries({ queryKey: trainingKeys.history(uid) })
      navigate('/treino/historico', { replace: true })
    },
  })

  const back = fresh ? null : <BackLink to="/treino/historico">Histórico</BackLink>

  if (query.isPending) {
    return (
      <>
        {back}
        <LoadingLine>Abrindo o resumo</LoadingLine>
      </>
    )
  }
  if (query.isError) {
    return (
      <>
        {back}
        <ErrorBlock message={errorMessage(query.error)} onRetry={() => query.refetch()} />
      </>
    )
  }
  const session = query.data
  if (session?.status === 'active') {
    return (
      <>
        <BackLink to="/treino">Treino</BackLink>
        <h1 className="jf-display mt-4 text-[2.5rem]">Treino continua em andamento</h1>
        <p className="mt-2 text-muted-foreground">A conclusão não foi confirmada. Continue a sessão e tente concluir de novo.</p>
        <Button asChild className="mt-4"><Link to={workoutPath('sessao', session)}>Continuar treino</Link></Button>
      </>
    )
  }
  if (!session || session.status !== 'done') {
    return (
      <>
        <BackLink to="/treino/historico">Histórico</BackLink>
        <h1 className="jf-display mt-4 text-[2.5rem]">Treino não encontrado</h1>
        <p className="mt-2 text-muted-foreground">Ele foi excluído ou ainda não foi concluído.</p>
      </>
    )
  }

  const totals = session.totals ?? { volumeKg: 0, sets: 0, reps: 0 }
  const compare = compareWithPrevious(session)
  const highlight = sessionHighlight(session)
  const prs = session.prs ?? []
  const names = new Map(session.exercises.map((exercise) => [exercise.exerciseId, exercise.ex.name]))
  const secondary = secondaryMuscles(session.exercises)
  const done = session.exercises.filter((exercise) => exercise.sets.some((set) => set.done))
  const duration = formatDuration(session.durationSec)
  const [durationValue, durationUnit] = duration === '–' ? ['–', ''] : duration.split(/ (?=[a-z]+$)/)

  return (
    <>
      {back}
      <header className={cn('jf-rise mb-6', fresh ? 'mt-6' : 'mt-3')}>
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/[0.14] text-primary">
            {prs.length ? <Trophy className="size-6" strokeWidth={2} aria-hidden="true" /> : <CircleCheck className="size-6" strokeWidth={2} aria-hidden="true" />}
          </span>
          <p className="text-[15px] font-semibold text-primary">
            {queued ? 'Aguardando confirmação do servidor' : prs.length ? plural(prs.length, 'recorde batido', 'recordes batidos') : 'Treino concluído'}
          </p>
        </div>
        <h1 className="jf-display mt-4 text-[2.75rem] leading-[0.95]">{session.dayName}</h1>
        <p className="mt-2 text-muted-foreground">
          {formatLongDate(session.date)}
          {session.retro ? ' · registrado depois' : ''}
        </p>
      </header>

      {(queued || location.state?.pending) && (
        <p role="status" className="mb-4 rounded-2xl bg-secondary px-4 py-3 text-[15px] text-secondary-foreground">
          {queued
            ? 'Treino guardado neste aparelho. Aguardando confirmação do servidor.'
            : 'Treino concluído. Alguns recordes e o histórico de exercício entram quando a rede voltar.'}
        </p>
      )}

      <section aria-label="Números da sessão" className="jf-surface rounded-3xl p-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
          <Stat value={durationValue} unit={durationUnit} label="duração" />
          <Stat value={formatVolume(totals.volumeKg).replace(' kg', '')} unit="kg" label="volume" />
          <Stat value={totals.sets} label={totals.sets === 1 ? 'série' : 'séries'} />
          <Stat value={totals.reps} label="repetições" />
        </dl>
        <ProgressStoryButton label="Compartilhar treino" makeStory={() => workoutStory(session)} className="mt-5 w-full" />
      </section>

      {compare && (
        <section aria-labelledby="compare-title" className="jf-surface mt-4 rounded-3xl px-5 pb-2 pt-4">
          <h2 id="compare-title" className="text-[15px] font-semibold">
            Comparado com {formatDayMonth(compare.date)}
          </h2>
          <ul className="divide-y divide-border/70">
            <CompareRow label="Volume" delta={compare.volume} format={formatVolume} goodWhenUp />
            <CompareRow label="Duração" delta={compare.duration} format={formatDuration} />
            <CompareRow label="Séries" delta={compare.sets} format={(value) => String(value)} goodWhenUp percent={false} />
          </ul>
        </section>
      )}

      {prs.length > 0 && (
        <section aria-labelledby="records-title" className="mt-8">
          <h2 id="records-title" className="jf-display mb-3 text-[1.75rem]">
            Recordes
          </h2>
          <ul className="jf-surface divide-y divide-border/70 rounded-3xl">
            {recordsByExercise(prs).map((group) => (
              <li key={group.exerciseId} className="px-5 py-4">
                <p className="flex items-center gap-2 font-semibold">
                  <Trophy className="size-[18px] shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
                  <span className="min-w-0 truncate">{names.get(group.exerciseId) ?? 'Exercício'}</span>
                </p>
                <dl className="mt-2 space-y-2 pl-[26px]">
                  {group.records.map((record) => {
                    const before = formatRecordBefore(record)
                    return (
                      <div key={record.kind} className="flex items-baseline justify-between gap-3">
                        <dt className="min-w-0 text-[14px] text-muted-foreground">
                          {PR_LABELS[record.kind]}
                          {before ? ` · antes ${before}` : ''}
                        </dt>
                        <dd className="jf-num shrink-0 text-[1.25rem] leading-none text-primary">{formatRecordValue(record)}</dd>
                      </div>
                    )
                  })}
                </dl>
              </li>
            ))}
          </ul>
        </section>
      )}

      {highlight && (
        <section aria-labelledby="highlight-title" className="jf-surface mt-4 rounded-3xl p-5">
          <h2 id="highlight-title" className="mb-2 text-[15px] font-semibold">
            Destaque da sessão
          </h2>
          <Highlight highlight={highlight} />
        </section>
      )}

      <section aria-labelledby="muscles-title" className="mt-8">
        <h2 id="muscles-title" className="jf-display mb-3 text-[1.75rem]">
          Músculos trabalhados
        </h2>
        <div className="jf-surface flex items-center gap-5 rounded-3xl p-5">
          <BodyPair primary={session.muscles} secondary={secondary} width={64} gap={6} />
          <p className="min-w-0 text-[15px] leading-relaxed text-secondary-foreground">
            {session.muscles.length ? session.muscles.map((muscle) => MUSCLE_LABELS[muscle] ?? muscle).join(', ') : 'Nenhuma série marcada'}
          </p>
        </div>
      </section>

      <section aria-labelledby="exercises-title" className="mt-8">
        <h2 id="exercises-title" className="jf-display mb-3 text-[1.75rem]">
          Exercícios
        </h2>
        <ul className="jf-surface divide-y divide-border/70 rounded-3xl">
          {done.map((exercise, index) => (
            <li key={`${exercise.itemId}-${index}`} className="px-5 py-3.5">
              <p className="font-semibold">{exercise.ex.name}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-muted-foreground">
                {exercise.sets
                  .filter((set) => set.done)
                  .map((set, setIndex) => (
                    <span key={setIndex} className="inline-flex items-center gap-1.5">
                      {setIndex > 0 && <span aria-hidden="true">·</span>}
                      <span className={cn(set.type === 'warmup' && 'opacity-70')}>{formatSet(set, exercise.ex.tracking)}</span>
                      {set.pr?.length > 0 && <PrBadge kinds={set.pr} />}
                    </span>
                  ))}
              </p>
            </li>
          ))}
          {done.length === 0 && <li className="px-5 py-4 text-muted-foreground">Nenhuma série marcada.</li>}
        </ul>
      </section>

      {session.note && (
        <p className="jf-surface mt-4 rounded-3xl px-5 py-4 text-[15px] text-secondary-foreground">
          <span className="font-semibold text-foreground">Observação:</span> {session.note}
        </p>
      )}

      <PublishWorkoutCard uid={uid} session={session} />

      {!fresh && (
        <div className="mt-8 grid gap-3">
          <Button asChild variant="secondary" size="lg">
            <Link to={`/treino/sessoes/${session.id}/editar`}>
              <PencilLine />
              Editar treino
            </Link>
          </Button>
          <ConfirmAction
            size="lg"
            className="w-full"
            icon={Trash2}
            label="Excluir treino"
            message={`Excluir o ${session.dayName} de ${formatDayMonth(session.date)}? Histórico, recordes e semana são recalculados.`}
            confirmLabel="Excluir"
            pending={remove.isPending}
            onConfirm={() => remove.mutate(session)}
          />
          {remove.isError && <ErrorLine>{errorMessage(remove.error)}</ErrorLine>}
        </div>
      )}

      {fresh && (
        <CtaBar>
          <Button size="lg" className="h-14 w-full text-base" onClick={() => navigate('/', { replace: true })}>
            <Check />
            Concluir
          </Button>
        </CtaBar>
      )}
    </>
  )
}
