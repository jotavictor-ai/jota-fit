import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Ellipsis, ListOrdered, X } from 'lucide-react'
import { ConfirmAction } from '@/components/ConfirmAction'
import { CtaBar } from '@/components/CtaBar'
import { ErrorLine, LoadingLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import { workoutPath } from '@/lib/program/alternates'
import { blockMeta } from '@/lib/program/blocks'
import { blockAt, playableVideo } from '@/lib/program/model'
import { formatShortDate, localDateKey, relativeDay } from '@/lib/training/dates'
import { firstPendingSet, sessionProgress } from '@/lib/training/flow'
import { formatClock, formatSet } from '@/lib/training/format'
import { bestBefore } from '@/lib/training/stats'
import { finishWorkout, saveEditedWorkout } from '@/lib/training/service'
import { discardSession, getExerciseStats } from '@/lib/training/store'
import { settleWrite } from '@/lib/writes'
import { plural } from '@/lib/utils'
import { useOwnSkills } from '@/features/skills/queries'
import { trainingKeys, useExerciseStatsMany } from '../queries'
import { reconcileLateSessionWrite } from '../late-write'
import { loadCatalog } from '@/lib/catalog/catalog'
import { ExerciseHeader, LastTime } from './ExercisePanel'
import { ExercisesSheet } from './ExercisesSheet'
import { FinishSheet } from './FinishSheet'
import { useNow, useWakeLock } from './hooks'
import { RestOverlay } from './RestOverlay'
import { SetList } from './SetList'
import { useSessionController } from './useSessionController'

const LibraryView = lazy(() => import('../LibraryView').then((module) => ({ default: module.LibraryView })))

function SessionClock({ startedAt }) {
  const now = useNow(1000)
  return <span className="jf-num text-[17px] leading-none text-primary">{formatClock(now - startedAt)}</span>
}

function TopBar({ title, subtitle, onLeft, leftLabel, leftIcon: LeftIcon, onTitle, titleLabel, onMenu }) {
  return (
    <div className="jf-safe-top sticky top-0 z-30 -mx-5 bg-background/95 px-2 shadow-[0_1px_0_hsl(var(--border)/0.7)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[720px] items-center gap-1">
        <Button variant="ghost" size="icon" className="size-12" aria-label={leftLabel} onClick={onLeft}>
          <LeftIcon />
        </Button>
        {onTitle ? (
          <button type="button" onClick={onTitle} aria-label={titleLabel} className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-1.5">
            <span className="flex max-w-full items-center gap-1 text-[15px] font-semibold">
              <span className="truncate">{title}</span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </span>
            {subtitle}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1 py-1.5">
            <span className="truncate text-[15px] font-semibold">{title}</span>
            {subtitle}
          </div>
        )}
        {onMenu ? (
          <Button variant="ghost" size="icon" className="size-12" aria-label="Menu do treino" onClick={onMenu}>
            <Ellipsis />
          </Button>
        ) : (
          <span className="size-12" aria-hidden="true" />
        )}
      </div>
    </div>
  )
}

// "Série 3 de 4 · 40 kg × 8" no mesmo exercício; com o nome quando muda (bi-set, próximo exercício).
function restNextLabel(session, next) {
  const exercise = next ? session.exercises[next.index] : null
  if (!exercise) return null
  const set = next.setIndex != null ? exercise.sets[next.setIndex] : null
  const setText = set ? `Série ${next.setIndex + 1} de ${exercise.sets.length} · ${formatSet(set, exercise.ex.tracking)}` : 'Exercício seguinte'
  return next.index === next.from ? setText : `${exercise.ex.name} · ${setText.charAt(0).toLowerCase()}${setText.slice(1)}`
}

// Sessão: um exercício por vez. mode 'live' (cronômetro, descanso, wake lock), 'retro' (outro dia, sem
// descanso automático) ou 'edit' (sessão concluída; grava só em "Salvar alterações").
export function SessionView({ uid, initial, program, mode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const live = mode === 'live'
  const editing = mode === 'edit'
  const today = localDateKey()

  const ids = useMemo(() => initial.exercises.map((exercise) => exercise.exerciseId), [initial.exercises])
  const [extraIds, setExtraIds] = useState([])
  const allIds = useMemo(() => [...ids, ...extraIds], [ids, extraIds])
  const statsMany = useExerciseStatsMany(uid, allIds)
  const statsKey = allIds.map((id) => `${id}:${statsMany.byId[id]?.count ?? '-'}`).join('|')
  const bestById = useMemo(
    () =>
      Object.fromEntries(
        allIds.map((id) => [id, editing ? bestBefore(statsMany.byId[id], initial.id, initial.date) : (statsMany.byId[id]?.best ?? null)]),
      ),
    // statsKey muda quando um resumo chega ou muda; byId é um objeto novo a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [statsKey, editing, initial.id, initial.date],
  )

  const controller = useSessionController({ uid, initial, mode, bestById })
  // Exercícios de progressão das skills em progresso (selo "rumo ao ..."); sem o mapa à mão, nada aparece.
  const skills = useOwnSkills({ enabled: !editing })
  const { session, cursor, actions, restControls } = controller
  const exercise = session.exercises[cursor.index] ?? session.exercises[0]
  const index = session.exercises.indexOf(exercise)

  const [sheet, setSheet] = useState(null) // 'list' | 'menu' | 'finish'
  const [finishing, setFinishing] = useState(false)
  const [finishError, setFinishError] = useState(null)
  const [actionError, setActionError] = useState(null)
  const pickingRef = useRef(false)
  const progress = sessionProgress(session.exercises)
  const allDone = progress.total > 0 && progress.done === progress.total

  useWakeLock(live)

  // Trocar/adicionar exercício sem internet: o catálogo já em memória (o service worker também guarda,
  // mas assim funciona mesmo antes dele). Depois da primeira pintura, para não pesar na abertura.
  useEffect(() => {
    if (editing) return undefined
    const timer = setTimeout(() => {
      queryClient.prefetchQuery({ queryKey: trainingKeys.catalog, queryFn: () => loadCatalog(), staleTime: Infinity, gcTime: Infinity })
    }, 1500)
    return () => clearTimeout(timer)
  }, [editing, queryClient])

  // Exercício novo na tela: começa do topo (nome, meta e última vez à vista).
  const previousIndex = useRef(index)
  useEffect(() => {
    if (previousIndex.current !== index) {
      previousIndex.current = index
      window.scrollTo({ top: 0 })
    }
  }, [index])

  const swapParam = params.get('trocar')
  const swapTarget = swapParam != null ? session.exercises[Number(swapParam)] : null
  const pickerMode = swapTarget ? 'swap' : params.get('adicionar') === '1' ? 'add' : null

  function openPicker(kind) {
    setSheet(null)
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (kind === 'swap') next.set('trocar', String(index))
        else next.set('adicionar', '1')
        return next
      },
      { replace: false },
    )
  }

  function closePicker() {
    if (location.key !== 'default') navigate(-1)
    else setParams({}, { replace: true })
  }

  async function pick(picked) {
    if (pickingRef.current) return
    pickingRef.current = true
    setActionError(null)
    try {
      // Sem rede e sem cópia: entra com a meta, e o resumo dele não é marcado como "nunca fez".
      const read = await getExerciseStats(uid, picked.id).then(
        (stats) => ({ known: true, stats }),
        () => ({ known: false }),
      )
      if (read.known) queryClient.setQueryData(trainingKeys.exerciseStats(uid, picked.id), read.stats)
      setExtraIds((list) => (list.includes(picked.id) ? list : [...list, picked.id]))
      const lastSets = read.stats?.last?.sets
      if (pickerMode === 'swap') actions.swap(Number(swapParam), picked, lastSets)
      else actions.add(picked, lastSets)
      closePicker()
    } finally {
      pickingRef.current = false
    }
  }

  async function handleDiscard() {
    try {
      controller.flush()
      await settleWrite(discardSession(uid, session), {
        ms: 1200,
        onLateError: (error) => reconcileLateSessionWrite({ queryClient, uid, sessionId: session.id, operation: 'discard', before: session, error }),
      })
      controller.stopWriting()
      queryClient.setQueryData(trainingKeys.activeSession(uid), null)
      navigate(workoutPath('dia', session), { replace: true })
    } catch (err) {
      setActionError(errorMessage(err))
    }
  }

  async function handleFinish({ durationSec, note }) {
    setFinishing(true)
    setFinishError(null)
    try {
      controller.flush()
      const current = controller.getSession()
      // Dias do programa ativo (ciclos completos e "3/4" do painel do personal): só se a sessão é dele.
      const programDays = program?.id === current.programId ? program.days?.length : undefined
      const result = editing
        ? await saveEditedWorkout(uid, initial, current, { durationSec, note })
        : await finishWorkout(uid, current, { durationSec, note, programDays })
      const previous = {
        training: queryClient.getQueryData(trainingKeys.stats(uid)),
        reports: queryClient.getQueryData(trainingKeys.reports(uid)),
        exercises: Object.fromEntries(Object.keys(result.exerciseStats).map((id) => [id, queryClient.getQueryData(trainingKeys.exerciseStats(uid, id))])),
      }
      const optimistic = { training: result.trainingStats ?? undefined, reports: result.reportsStats ?? undefined, exercises: result.exerciseStats }
      const writeStatusKey = trainingKeys.writeStatus(uid, session.id)
      const writeStatus = await settleWrite(result.commit, {
        ms: 1200,
        onLateSuccess: () => queryClient.setQueryData(writeStatusKey, 'saved'),
        onLateError: (error) => reconcileLateSessionWrite({ queryClient, uid, sessionId: session.id, operation: editing ? 'edit' : 'finish', before: editing ? initial : current, previous, optimistic, error }),
      })
      queryClient.setQueryData(writeStatusKey, writeStatus)
      controller.stopWriting()
      queryClient.setQueryData(trainingKeys.session(uid, session.id), result.session)
      if (!editing) queryClient.setQueryData(trainingKeys.activeSession(uid), null)
      // Resumo pendente (sem rede e sem cópia): a tela relê depois, em vez de mostrar "sem treinos".
      if (result.trainingStats) queryClient.setQueryData(trainingKeys.stats(uid), result.trainingStats)
      else queryClient.invalidateQueries({ queryKey: trainingKeys.stats(uid) })
      if (result.reportsStats) queryClient.setQueryData(trainingKeys.reports(uid), result.reportsStats)
      else queryClient.invalidateQueries({ queryKey: trainingKeys.reports(uid) })
      for (const [exerciseId, stats] of Object.entries(result.exerciseStats)) {
        queryClient.setQueryData(trainingKeys.exerciseStats(uid, exerciseId), stats)
      }
      queryClient.invalidateQueries({ queryKey: trainingKeys.history(uid) })
      navigate(`/treino/resumo/${session.id}`, { replace: true, state: { fresh: !editing, pending: Boolean(result.pending), queued: writeStatus === 'queued' } })
    } catch (err) {
      setFinishError(errorMessage(err))
      setFinishing(false)
    }
  }

  // ---------- topo ----------
  const position = `${index + 1}/${session.exercises.length}`
  const subtitle = live ? (
    <SessionClock startedAt={session.startedAt} />
  ) : (
    <span className="text-[13px] text-muted-foreground">
      {mode === 'retro' ? `Registro de ${relativeDay(session.date, today)}` : `Editando · ${formatShortDate(session.date)}`}
    </span>
  )

  // ---------- seletor (trocar / adicionar) ----------
  if (pickerMode) {
    const target = pickerMode === 'swap' ? swapTarget : null
    return (
      <>
        <TopBar
          title={pickerMode === 'swap' ? 'Trocar exercício' : 'Adicionar exercício'}
          subtitle={subtitle}
          leftIcon={X}
          leftLabel="Fechar a biblioteca"
          onLeft={closePicker}
        />
        <header className="mb-4 mt-2">
          <h1 className="jf-display text-[2rem] leading-[0.95] [overflow-wrap:anywhere]">
            {target ? `No lugar de ${target.ex.name}` : `Extra no ${session.dayName}`}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {target ? `Mostrando ${target.ex.group}. Toque no exercício que vai fazer.` : 'Entra no fim do treino, com o esquema padrão.'}
          </p>
        </header>
        <Suspense fallback={<LoadingLine>Abrindo a biblioteca</LoadingLine>}>
          <LibraryView
            key={pickerMode}
            mode="picker"
            initialFilters={target ? { grupo: target.ex.group } : undefined}
            pickVerb={target ? 'Trocar por' : 'Adicionar'}
            onPick={pick}
            onCreated={pick}
          />
        </Suspense>
      </>
    )
  }

  // ---------- exercício atual ----------
  const [start, end] = blockAt(session.exercises, index)
  const groupInfo =
    end > start
      ? {
          size: end - start + 1,
          others: session.exercises.slice(start, end + 1).filter((item) => item !== exercise).map((item) => item.ex.name),
        }
      : null
  const item = exercise.swappedFrom ? null : program?.days?.flatMap((day) => day.items ?? []).find((candidate) => candidate.id === exercise.itemId)
  const currentBlock = blockMeta(exercise.block)
  const nextIndex = index < session.exercises.length - 1 ? index + 1 : null
  const restNext = controller.rest ? restNextLabel(session, controller.rest.next) : null
  const error = controller.error ?? actionError

  return (
    <>
      <TopBar
        title={`${position} · ${currentBlock ? currentBlock.label : exercise.ex.group}`}
        subtitle={subtitle}
        leftIcon={editing ? ChevronLeft : ChevronDown}
        leftLabel={editing ? 'Voltar ao resumo sem salvar' : 'Minimizar (o treino continua)'}
        onLeft={() => (editing ? navigate(`/treino/resumo/${session.id}`, { replace: true }) : navigate('/'))}
        onTitle={() => setSheet('list')}
        titleLabel={`Exercício ${index + 1} de ${session.exercises.length}, ${currentBlock ? currentBlock.label : exercise.ex.group}. Ver os exercícios do treino`}
        onMenu={editing ? null : () => setSheet('menu')}
      />

      <div className="pt-2">
        {error && (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-2xl bg-destructive/[0.08] px-4 py-3">
            <ErrorLine>{error}</ErrorLine>
            <Button
              variant="ghost"
              size="sm"
              className="-my-1.5 -mr-2 shrink-0"
              onClick={() => {
                controller.clearError()
                setActionError(null)
              }}
            >
              Ok
            </Button>
          </div>
        )}

        <ExerciseHeader
          exercise={exercise}
          block={currentBlock}
          groupInfo={groupInfo}
          note={item?.note}
          video={item ? playableVideo(item, program) : null}
          canChange={!editing}
          onSwap={() => openPicker('swap')}
          onSkip={() => actions.skip(index)}
          towards={skills.view?.targets.get(exercise.exerciseId) ?? null}
        />

        {exercise.skipped ? (
          <div className="jf-surface mt-5 flex items-center justify-between gap-3 rounded-3xl px-5 py-4">
            <p className="text-muted-foreground">Exercício pulado.</p>
            <Button variant="secondary" onClick={() => actions.unskip(index)}>
              Fazer agora
            </Button>
          </div>
        ) : (
          <>
            {/* Editando uma concluída, a "última vez" seria ela mesma: fica de fora. */}
            {!editing && (
              <div className="mt-5">
                <LastTime
                  stats={statsMany.byId[exercise.exerciseId]}
                  status={statsMany.statusById[exercise.exerciseId]}
                  tracking={exercise.ex.tracking}
                  today={today}
                  exercise={exercise}
                />
              </div>
            )}
            <div className="mt-4">
              <SetList
                exercise={exercise}
                index={index}
                selected={cursor.index === index ? cursor.setIndex : firstPendingSet(exercise)}
                onSelect={actions.selectSet}
                onToggle={actions.toggleDone}
                onCycle={actions.cycleType}
                onChange={actions.changeSet}
                onAdd={actions.appendSet}
                onRemove={actions.deleteSet}
              />
            </div>
          </>
        )}
      </div>

      <CtaBar>
        {editing ? (
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button variant="secondary" size="lg" className="h-14" onClick={() => navigate(`/treino/resumo/${session.id}`, { replace: true })}>
              Cancelar
            </Button>
            <Button size="lg" className="h-14 text-base" onClick={() => setSheet('finish')} disabled={!controller.dirty}>
              <Check />
              Salvar alterações
            </Button>
          </div>
        ) : allDone ? (
          <Button size="lg" className="h-14 w-full text-base" onClick={() => setSheet('finish')}>
            <Check />
            Concluir treino
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="icon"
              className="size-14 shrink-0 rounded-2xl"
              aria-label="Exercício anterior"
              disabled={index === 0}
              onClick={() => actions.goTo(index - 1)}
            >
              <ChevronLeft />
            </Button>
            {nextIndex != null ? (
              <Button variant="secondary" size="lg" className="h-14 min-w-0 flex-1 justify-between rounded-2xl" onClick={() => actions.goTo(nextIndex)}>
                <span className="min-w-0 truncate text-left">
                  <span className="block text-[12px] font-medium text-muted-foreground">Próximo</span>
                  <span className="block truncate">{session.exercises[nextIndex].ex.name}</span>
                </span>
                <ChevronRight className="shrink-0" />
              </Button>
            ) : (
              <Button variant="secondary" size="lg" className="h-14 flex-1 rounded-2xl" onClick={() => setSheet('list')}>
                <ListOrdered />
                Exercícios do treino
              </Button>
            )}
          </div>
        )}
      </CtaBar>

      {live && <RestOverlay rest={controller.rest} controls={restControls} nextLabel={restNext} startedAt={session.startedAt} exercises={session.exercises} />}

      <ExercisesSheet
        open={sheet === 'list'}
        onClose={() => setSheet(null)}
        exercises={session.exercises}
        current={index}
        canChange={!editing}
        onGo={(target) => {
          actions.goTo(target)
          setSheet(null)
        }}
        onUnskip={(target) => {
          actions.unskip(target)
          setSheet(null)
        }}
        onAdd={() => openPicker('add')}
      />

      <Sheet
        open={sheet === 'menu'}
        onClose={() => setSheet(null)}
        title={session.dayName}
        subtitle={`${plural(progress.done, 'série feita', 'séries feitas')} de ${progress.total}${session.retro ? ` · registro de ${relativeDay(session.date, today)}` : ''}`}
      >
        <div className="grid gap-2 pt-1">
          <Button size="lg" className="h-14 text-base" onClick={() => setSheet('finish')}>
            <Check />
            Concluir treino
          </Button>
          <Button variant="secondary" size="lg" onClick={() => setSheet('list')}>
            <ListOrdered />
            Exercícios do treino
          </Button>
          <ConfirmAction
            size="lg"
            className="w-full"
            label="Descartar treino"
            message={`Descartar o ${session.dayName}? As séries marcadas não entram no histórico.`}
            confirmLabel="Descartar"
            onConfirm={handleDiscard}
          />
        </div>
      </Sheet>

      <FinishSheet
        open={sheet === 'finish'}
        onClose={() => setSheet(null)}
        session={session}
        mode={mode}
        startedAt={session.startedAt}
        pending={finishing}
        error={finishError}
        onConfirm={handleFinish}
      />
    </>
  )
}
