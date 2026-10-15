// Ordem da sessão (sem Firebase), testada em flow.test.js.
// Exercício solto: série, descanso, série... Bi-set (itens seguidos com o mesmo groupId): A1, B1,
// descanso, A2, B2, descanso... Pulado não entra na ordem. Descanso de uma rodada = o maior do grupo.
import { blockAt } from '../program/model.js'

export function firstPendingSet(exercise) {
  if (!exercise || exercise.skipped) return -1
  return exercise.sets.findIndex((set) => !set.done)
}

function hasPending(exercise) {
  return firstPendingSet(exercise) >= 0
}

export function isComplete(exercise) {
  return Boolean(exercise.skipped) || !hasPending(exercise)
}

// Próximo exercício com série por fazer depois de `index` (dá a volta para os que ficaram para trás).
export function nextPendingAfter(exercises, index) {
  for (let i = index + 1; i < exercises.length; i += 1) if (hasPending(exercises[i])) return i
  for (let i = 0; i <= Math.min(index, exercises.length - 1); i += 1) if (hasPending(exercises[i])) return i
  return null
}

// Onde a sessão está: o primeiro exercício com série por fazer (ou o primeiro, se acabou).
export function currentIndex(exercises) {
  const index = exercises.findIndex(hasPending)
  return index >= 0 ? index : 0
}

// Depois de marcar uma série do exercício `index`: para onde ir e se descansa antes.
// { index: próximo exercício ou null (acabou), rest: descansa?, restSec }
export function afterSetDone(exercises, index) {
  const exercise = exercises[index]
  const [start, end] = blockAt(exercises, index)
  if (end > start) {
    for (let i = index + 1; i <= end; i += 1) {
      if (hasPending(exercises[i])) return { index: i, rest: false, restSec: 0 }
    }
    const members = exercises.slice(start, end + 1)
    const restSec = Math.max(0, ...members.map((member) => member.target?.restSec ?? 0))
    for (let i = start; i <= end; i += 1) {
      if (hasPending(exercises[i])) return { index: i, rest: restSec > 0, restSec }
    }
    const next = nextPendingAfter(exercises, end)
    return { index: next, rest: next != null && restSec > 0, restSec: next != null ? restSec : 0 }
  }
  const restSec = exercise?.target?.restSec ?? 0
  if (hasPending(exercise)) return { index, rest: restSec > 0, restSec }
  const next = nextPendingAfter(exercises, index)
  return { index: next, rest: next != null && restSec > 0, restSec: next != null ? restSec : 0 }
}

// Progresso (anel do "Continuar treino"): séries feitas sobre o total, sem os exercícios pulados.
export function sessionProgress(exercises) {
  let done = 0
  let total = 0
  for (const exercise of exercises ?? []) {
    if (exercise.skipped) continue
    total += exercise.sets.length
    done += exercise.sets.filter((set) => set.done).length
  }
  return { done, total, ratio: total ? done / total : 0 }
}

// Estado na lista "Exercícios do treino".
export function exerciseState(exercise) {
  if (exercise.skipped) return 'skipped'
  const done = exercise.sets.filter((set) => set.done).length
  if (exercise.sets.length > 0 && done === exercise.sets.length) return 'done'
  return done > 0 ? 'progress' : 'pending'
}
