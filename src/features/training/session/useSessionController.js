import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { recordInstallAction } from '@/features/profile/install'
import { errorMessage } from '@/lib/errors'
import { afterSetDone, currentIndex, firstPendingSet, nextPendingAfter } from '@/lib/training/flow'
import { nextSetType } from '@/lib/training/metrics'
import { adjustRest, isRestPaused, pauseRest, restLeftMs, restoreRest, resumeRest, startRest } from '@/lib/training/rest'
import { addExercise, addSet, removeSet, setSetDone, setSkipped, swapExercise, updateSet } from '@/lib/training/session'
import { saveSessionProgress } from '@/lib/training/store'
import { settleWrite } from '@/lib/writes'
import { trainingKeys } from '../queries'
import { cancelAlarm, scheduleAlarm, unlockAudio } from './alarm'
import { readLocalState, writeLocalState } from './hooks'

// Valor digitado no stepper espera um pouco (vários toques viram uma gravação); ✓ e mudanças de
// estrutura gravam na hora. Tudo vai para o cache local primeiro: offline, sobe quando a rede voltar.
const WRITE_DELAY_MS = 800

function createWriter(uid, sessionId, onError) {
  let pending = null
  let timer = null
  function flush(onSaved) {
    clearTimeout(timer)
    timer = null
    if (!pending) return
    const data = pending
    pending = null
    settleWrite(saveSessionProgress(uid, sessionId, data), { onLateError: onError }).then(onSaved).catch(onError)
  }
  return {
    schedule(session, immediate, onSaved) {
      pending = session
      clearTimeout(timer)
      if (immediate) flush(onSaved)
      else timer = setTimeout(flush, WRITE_DELAY_MS)
    },
    flush: () => flush(),
    cancel() {
      clearTimeout(timer)
      timer = null
      pending = null
    },
  }
}

function pendingOrNull(exercise) {
  const index = firstPendingSet(exercise)
  return index >= 0 ? index : null
}

function initialCursor(session, saved) {
  const exercises = session.exercises
  const cursor = saved?.cursor
  if (cursor && Number.isInteger(cursor.index) && cursor.index >= 0 && cursor.index < exercises.length) {
    const sets = exercises[cursor.index].sets
    const setIndex = Number.isInteger(cursor.setIndex) && cursor.setIndex < sets.length ? cursor.setIndex : pendingOrNull(exercises[cursor.index])
    return { index: cursor.index, setIndex }
  }
  const index = currentIndex(exercises)
  return { index, setIndex: pendingOrNull(exercises[index]) }
}

// Sessão em memória + gravação. mode: 'live' (cronômetro e descanso), 'retro' (registro de outro dia,
// sem descanso) ou 'edit' (sessão concluída: nada é gravado até "Salvar alterações").
export function useSessionController({ uid, initial, mode, bestById }) {
  const queryClient = useQueryClient()
  const live = mode === 'live'
  const persisted = mode !== 'edit'
  const [session, setSession] = useState(initial)
  const sessionRef = useRef(initial)
  const bestRef = useRef(bestById)
  const [saved] = useState(() => (persisted ? readLocalState(initial.id) : null))
  // Editar uma concluída começa do primeiro exercício; em andamento, de onde parou.
  const [cursor, setCursor] = useState(() => (persisted ? initialCursor(initial, saved) : { index: 0, setIndex: null }))
  const [rest, setRestState] = useState(() => (live ? restoreRest(saved?.rest, Date.now()) : null))
  const restRef = useRef(rest)
  const [error, setError] = useState(null)
  const [writer] = useState(() => (persisted ? createWriter(uid, initial.id, (err) => setError(errorMessage(err))) : null))
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    bestRef.current = bestById
  }, [bestById])

  useEffect(() => {
    if (persisted) writeLocalState(initial.id, { cursor, rest })
  }, [persisted, initial.id, cursor, rest])

  // Descanso restaurado (recarregou a página): reagenda o alarme do que falta. O som só volta depois de
  // um toque (regra do navegador): no primeiro toque, destrava o áudio e reagenda com o bip.
  useEffect(() => {
    if (!live) return undefined
    const running = () => {
      const current = restRef.current
      return current && !isRestPaused(current) && current.endsAt > Date.now() ? current : null
    }
    if (running()) scheduleAlarm(running().endsAt)
    const onFirstTouch = () => {
      unlockAudio().then((ok) => {
        if (ok && running()) scheduleAlarm(running().endsAt)
      })
    }
    document.addEventListener('pointerdown', onFirstTouch, { once: true, capture: true })
    return () => document.removeEventListener('pointerdown', onFirstTouch, { capture: true })
  }, [live])

  // Sair da tela, trocar de app ou fechar: o que estava esperando grava agora.
  useEffect(() => {
    if (!writer) return undefined
    const onHide = () => {
      if (document.visibilityState === 'hidden') writer.flush()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', writer.flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', writer.flush)
      writer.flush()
    }
  }, [writer])

  const commit = useCallback(
    (next, { immediate = false, onSaved } = {}) => {
      sessionRef.current = next
      setSession(next)
      setDirty(true)
      if (persisted) {
        queryClient.setQueryData(trainingKeys.activeSession(uid), next)
        writer.schedule(next, immediate, onSaved)
      }
    },
    [persisted, queryClient, uid, writer],
  )

  // ---------- descanso ----------

  const setRest = useCallback((value) => {
    restRef.current = value
    setRestState(value)
  }, [])

  const endRest = useCallback(
    ({ cancel = true } = {}) => {
      if (cancel) cancelAlarm()
      setRest(null)
    },
    [setRest],
  )

  const beginRest = useCallback(
    (seconds, next) => {
      const started = startRest(Date.now(), seconds, { next })
      setRest(started)
      scheduleAlarm(started.endsAt)
    },
    [setRest],
  )

  const restControls = useMemo(
    () => ({
      pause: () => {
        cancelAlarm()
        setRest(pauseRest(restRef.current, Date.now()))
      },
      resume: () => {
        unlockAudio()
        const resumed = resumeRest(restRef.current, Date.now())
        setRest(resumed)
        if (resumed) scheduleAlarm(resumed.endsAt)
      },
      adjust: (deltaSec) => {
        unlockAudio()
        const now = Date.now()
        const adjusted = adjustRest(restRef.current, now, deltaSec)
        if (!adjusted) return
        if (restLeftMs(adjusted, now) <= 0) {
          endRest()
          return
        }
        setRest(adjusted)
        if (!isRestPaused(adjusted)) scheduleAlarm(adjusted.endsAt)
      },
      skip: () => endRest(),
      // Acabou sozinho: o alarme já está agendado para este instante (não cancela).
      finished: () => endRest({ cancel: false }),
    }),
    [endRest, setRest],
  )

  // ---------- séries ----------

  const toggleDone = useCallback(
    (index, setIndex) => {
      const current = sessionRef.current
      const done = !current.exercises[index].sets[setIndex].done
      const next = setSetDone(current, index, setIndex, done, { now: Date.now(), bestById: bestRef.current })
      commit(next, { immediate: true, onSaved: done ? recordInstallAction : undefined })
      if (!done) {
        setCursor({ index, setIndex })
        return
      }
      if (live) unlockAudio()
      const flow = afterSetDone(next.exercises, index)
      if (flow.index == null) {
        setCursor({ index, setIndex: null })
        return
      }
      const nextSet = pendingOrNull(next.exercises[flow.index])
      setCursor({ index: flow.index, setIndex: nextSet })
      if (live && flow.rest) beginRest(flow.restSec, { from: index, index: flow.index, setIndex: nextSet })
    },
    [beginRest, commit, live],
  )

  const changeSet = useCallback(
    (index, setIndex, patch) => {
      commit(updateSet(sessionRef.current, index, setIndex, patch, { bestById: bestRef.current }))
    },
    [commit],
  )

  const cycleType = useCallback(
    (index, setIndex) => {
      const set = sessionRef.current.exercises[index].sets[setIndex]
      commit(updateSet(sessionRef.current, index, setIndex, { type: nextSetType(set.type) }, { bestById: bestRef.current }), { immediate: true })
    },
    [commit],
  )

  const appendSet = useCallback(
    (index) => {
      const next = addSet(sessionRef.current, index)
      commit(next, { immediate: true })
      setCursor({ index, setIndex: next.exercises[index].sets.length - 1 })
    },
    [commit],
  )

  const deleteSet = useCallback(
    (index, setIndex) => {
      const next = removeSet(sessionRef.current, index, setIndex, { bestById: bestRef.current })
      commit(next, { immediate: true })
      setCursor({ index, setIndex: pendingOrNull(next.exercises[index]) })
    },
    [commit],
  )

  // ---------- exercícios ----------

  const goTo = useCallback((index) => {
    const exercise = sessionRef.current.exercises[index]
    if (!exercise) return
    setCursor({ index, setIndex: pendingOrNull(exercise) })
  }, [])

  const selectSet = useCallback((index, setIndex) => setCursor({ index, setIndex }), [])

  const skip = useCallback(
    (index) => {
      const next = setSkipped(sessionRef.current, index, true)
      commit(next, { immediate: true })
      const target = nextPendingAfter(next.exercises, index)
      if (target != null) setCursor({ index: target, setIndex: pendingOrNull(next.exercises[target]) })
    },
    [commit],
  )

  const unskip = useCallback(
    (index) => {
      const next = setSkipped(sessionRef.current, index, false)
      commit(next, { immediate: true })
      setCursor({ index, setIndex: pendingOrNull(next.exercises[index]) })
    },
    [commit],
  )

  const swap = useCallback(
    (index, exercise, lastSets) => {
      const result = swapExercise(sessionRef.current, index, exercise, { lastSets })
      commit(result.session, { immediate: true })
      setCursor({ index: result.index, setIndex: pendingOrNull(result.session.exercises[result.index]) })
    },
    [commit],
  )

  const add = useCallback(
    (exercise, lastSets) => {
      const result = addExercise(sessionRef.current, exercise, { lastSets })
      commit(result.session, { immediate: true })
      setCursor({ index: result.index, setIndex: pendingOrNull(result.session.exercises[result.index]) })
    },
    [commit],
  )

  // Concluir/descartar: o que estava esperando não grava mais (o batch leva a sessão inteira).
  const stopWriting = useCallback(() => {
    writer?.cancel()
    cancelAlarm()
    writeLocalState(initial.id, null)
  }, [initial.id, writer])

  return {
    session,
    getSession: () => sessionRef.current,
    cursor,
    rest,
    error,
    clearError: () => setError(null),
    dirty,
    restControls,
    actions: { toggleDone, changeSet, cycleType, appendSet, deleteSet, goTo, selectSet, skip, unskip, swap, add },
    stopWriting,
    flush: () => writer?.flush(),
  }
}
