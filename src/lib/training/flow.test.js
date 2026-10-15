import { describe, expect, test } from 'vitest'
import { afterSetDone, currentIndex, exerciseState, nextPendingAfter, sessionProgress } from './flow.js'

const sets = (done, total) => Array.from({ length: total }, (_, i) => ({ type: 'work', reps: 10, done: i < done }))
const ex = (name, done, total, extra = {}) => ({ exerciseId: name, target: { sets: total, restSec: 90 }, sets: sets(done, total), ...extra })

// Simula o treino: marca sempre a próxima série do exercício atual e anota a ordem e os descansos.
function walk(exercises) {
  const list = exercises.map((item) => ({ ...item, sets: item.sets.map((set) => ({ ...set })) }))
  const steps = []
  let index = currentIndex(list)
  for (let guard = 0; guard < 50 && index != null; guard += 1) {
    const exercise = list[index]
    const setIndex = exercise.sets.findIndex((set) => !set.done)
    exercise.sets[setIndex].done = true
    steps.push(`${exercise.exerciseId}${setIndex + 1}`)
    const next = afterSetDone(list, index)
    if (next.rest) steps.push('descanso')
    index = next.index
  }
  return steps
}

describe('ordem da sessão', () => {
  test('exercício solto: série, descanso, série; descansa antes do próximo exercício', () => {
    expect(walk([ex('A', 0, 2), ex('B', 0, 1)])).toEqual(['A1', 'descanso', 'A2', 'descanso', 'B1'])
  })

  test('bi-set: A1, B1, descanso, A2, B2, descanso...', () => {
    const steps = walk([ex('A', 0, 3, { groupId: 'g' }), ex('B', 0, 3, { groupId: 'g' }), ex('C', 0, 1)])
    expect(steps).toEqual(['A1', 'B1', 'descanso', 'A2', 'B2', 'descanso', 'A3', 'B3', 'descanso', 'C1'])
  })

  test('bi-set com séries diferentes: a sobra do A vem sozinha', () => {
    const steps = walk([ex('A', 0, 3, { groupId: 'g' }), ex('B', 0, 2, { groupId: 'g' })])
    expect(steps).toEqual(['A1', 'B1', 'descanso', 'A2', 'B2', 'descanso', 'A3'])
  })

  test('tri-set e descanso da rodada = o maior do grupo', () => {
    const list = [
      ex('A', 1, 2, { groupId: 'g', target: { sets: 2, restSec: 30 } }),
      ex('B', 1, 2, { groupId: 'g', target: { sets: 2, restSec: 0 } }),
      ex('C', 1, 2, { groupId: 'g', target: { sets: 2, restSec: 60 } }),
    ]
    expect(afterSetDone(list, 2)).toEqual({ index: 0, rest: true, restSec: 60 })
    expect(afterSetDone(list, 0)).toEqual({ index: 1, rest: false, restSec: 0 })
  })

  test('sem descanso prescrito, segue direto', () => {
    const list = [ex('A', 1, 3, { target: { sets: 3, restSec: 0 } })]
    expect(afterSetDone(list, 0)).toEqual({ index: 0, rest: false, restSec: 0 })
  })

  test('exercício pulado sai da ordem; o que ficou para trás volta no fim', () => {
    const list = [ex('A', 0, 1), ex('B', 0, 1, { skipped: true }), ex('C', 1, 1)]
    expect(currentIndex(list)).toBe(0)
    list[0].sets[0].done = true
    expect(afterSetDone(list, 0)).toEqual({ index: null, rest: false, restSec: 0 })
    expect(nextPendingAfter([ex('A', 0, 1), ex('B', 1, 1)], 1)).toBe(0)
  })

  test('acabou: índice null, sem descanso', () => {
    expect(afterSetDone([ex('A', 2, 2)], 0)).toEqual({ index: null, rest: false, restSec: 0 })
  })
})

describe('progresso e estado', () => {
  test('séries feitas sobre o total, sem os pulados', () => {
    expect(sessionProgress([ex('A', 2, 4), ex('B', 0, 3, { skipped: true }), ex('C', 1, 2)])).toEqual({ done: 3, total: 6, ratio: 0.5 })
  })

  test('estado na lista de exercícios', () => {
    expect(exerciseState(ex('A', 0, 3))).toBe('pending')
    expect(exerciseState(ex('A', 1, 3))).toBe('progress')
    expect(exerciseState(ex('A', 3, 3))).toBe('done')
    expect(exerciseState(ex('A', 3, 3, { skipped: true }))).toBe('skipped')
  })
})
