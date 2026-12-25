import { describe, expect, test } from 'vitest'
import {
  addExercise,
  addSet,
  compareWithPrevious,
  createSession,
  exercisesById,
  finishSession,
  removeSet,
  sanitizeExercise,
  sanitizeSet,
  sessionHighlight,
  sessionMuscles,
  setSetDone,
  setSkipped,
  swapExercise,
  updateSet,
  withRecords,
} from './session.js'

const bench = {
  name: 'Supino reto com barra',
  group: 'Peito',
  primary: ['chest'],
  secondary: ['triceps', 'front-deltoids'],
  view: 'anterior',
  focus: 'upper',
  equipment: 'Barra',
  tracking: 'weight_reps',
}
const fly = { ...bench, name: 'Crucifixo com halteres', equipment: 'Halter' }
const plank = { ...bench, name: 'Prancha', group: 'Abdômen', primary: ['abs'], secondary: [], tracking: 'duration' }

const program = {
  id: 'p1',
  name: 'Força',
  days: [
    {
      id: 'dA',
      name: 'Treino A',
      items: [
        { id: 'i1', exerciseId: 'bench', ex: { ...bench, steps: ['Deite no banco.'] }, sets: 3, repMin: 8, repMax: 10, loadKg: 40, restSec: 90 },
        { id: 'i2', exerciseId: 'fly', ex: fly, sets: 2, repMin: 10, repMax: 12, restSec: 60, groupId: 'g1' },
        { id: 'i3', exerciseId: 'plank', ex: plank, sets: 2, durationSec: 45, restSec: 30, groupId: 'g1' },
      ],
    },
  ],
}

const NOW = 1_760_522_400_000
const lastBench = { last: { sessionId: 's0', date: '2026-10-08', sets: [{ type: 'warmup', weightKg: 20, reps: 12 }, { type: 'work', weightKg: 42.5, reps: 8 }] } }

function start(statsById = {}) {
  return createSession({ program, day: program.days[0], statsById, date: '2026-10-15', now: NOW })
}

describe('criar sessão', () => {
  test('dia do programa vira sessão ativa com meta, snapshot sem passo a passo e séries preenchidas', () => {
    const session = start({ bench: lastBench })
    expect(session).toMatchObject({ programId: 'p1', programName: 'Força', dayId: 'dA', dayName: 'Treino A', status: 'active', startedAt: NOW, date: '2026-10-15', retro: false })
    const [first, second, third] = session.exercises
    expect(first.ex.steps).toBeUndefined()
    expect(first.target).toEqual({ sets: 3, repMin: 8, repMax: 10, loadKg: 40, restSec: 90 })
    expect(first.sets.map((set) => `${set.type}:${set.weightKg}x${set.reps}`)).toEqual(['warmup:20x12', 'work:42.5x8', 'work:42.5x8', 'work:42.5x8'])
    expect(second.sets).toEqual([
      { type: 'work', reps: 10, done: false },
      { type: 'work', reps: 10, done: false },
    ])
    expect(third.sets[0]).toEqual({ type: 'work', durationSec: 45, done: false })
    expect(second.groupId).toBe('g1')
    expect(session.totals).toEqual({ volumeKg: 0, sets: 0, reps: 0, durationSec: 0 })
  })

  test('retroativa guarda a data escolhida', () => {
    const session = createSession({ program, day: program.days[0], date: '2026-10-14', retro: true, now: NOW })
    expect(session).toMatchObject({ date: '2026-10-14', retro: true })
  })

  test('preserva block válido na sessão e ao trocar exercício, e omite quando ausente', () => {
    const blockedProgram = {
      ...program,
      days: [{
        ...program.days[0],
        items: [
          { ...program.days[0].items[0], block: 'forca' },
          { ...program.days[0].items[1], block: 'invalido' },
          program.days[0].items[2],
        ],
      }],
    }
    const session = createSession({ program: blockedProgram, day: blockedProgram.days[0], date: '2026-10-15', now: NOW })
    expect(session.exercises[0].block).toBe('forca')
    expect('block' in session.exercises[1]).toBe(false)
    expect('block' in session.exercises[2]).toBe(false)
    const swapped = swapExercise(session, 0, { id: 'dumbbell-bench', ...bench, name: 'Supino halteres' }, { lastSets: null })
    expect(swapped.session.exercises[0].block).toBe('forca')
  })
})

describe('séries', () => {
  test('marcar feita grava a hora, soma nos totais e recalcula os selos', () => {
    const best = { bench: { weightKg: 42.5, reps: 8, volumeKg: 700, e1rm: 60 } }
    let session = start({ bench: lastBench })
    session = updateSet(session, 0, 1, { weightKg: 45 }, { bestById: best })
    session = setSetDone(session, 0, 1, true, { now: NOW + 1000, bestById: best })
    const set = session.exercises[0].sets[1]
    expect(set).toMatchObject({ done: true, doneAt: NOW + 1000, weightKg: 45, pr: ['weight'] })
    expect(session.totals).toEqual({ volumeKg: 360, sets: 1, reps: 8, durationSec: 0 })
    expect(session.prs).toEqual([{ exerciseId: 'bench', kind: 'weight', value: 45, before: 42.5 }])
    session = setSetDone(session, 0, 1, false, { bestById: best })
    expect(session.exercises[0].sets[1].doneAt).toBeUndefined()
    expect(session.exercises[0].sets[1].pr).toBeUndefined()
    expect(session.prs).toEqual([])
  })

  test('adicionar e remover série', () => {
    let session = start()
    session = addSet(session, 0)
    expect(session.exercises[0].sets).toHaveLength(4)
    expect(session.exercises[0].sets[3]).toEqual({ type: 'work', weightKg: 40, reps: 8, done: false })
    session = removeSet(session, 0, 0)
    expect(session.exercises[0].sets).toHaveLength(3)
  })

  test('pular e voltar a fazer', () => {
    let session = setSkipped(start(), 1, true)
    expect(session.exercises[1].skipped).toBe(true)
    session = setSkipped(session, 1, false)
    expect('skipped' in session.exercises[1]).toBe(false)
  })

  test('série limpa para gravar: números no intervalo, só os campos do registro', () => {
    expect(sanitizeSet({ type: 'x', weightKg: '22,5', reps: 8.4, durationSec: 30, done: true, doneAt: NOW, extra: undefined }, 'weight_reps')).toEqual({
      type: 'work',
      weightKg: 22.5,
      reps: 8,
      done: true,
      doneAt: NOW,
    })
    expect(sanitizeSet({ type: 'warmup', weightKg: -5, reps: 5000, done: false, doneAt: NOW, pr: ['weight'] }, 'weight_reps')).toEqual({
      type: 'warmup',
      weightKg: 0,
      reps: 999,
      done: false,
    })
  })
})

describe('trocar e adicionar exercício', () => {
  test('trocar antes de começar: mesmo lugar, mesmo esquema, carga não vem junto, guarda o original', () => {
    const { session, index } = swapExercise(start(), 0, { id: 'dumbbell-bench', ...bench, name: 'Supino com halteres' }, { lastSets: null })
    expect(index).toBe(0)
    const swapped = session.exercises[0]
    expect(swapped).toMatchObject({ itemId: 'i1', exerciseId: 'dumbbell-bench', swappedFrom: 'Supino reto com barra' })
    expect(swapped.target.loadKg).toBeUndefined()
    expect(swapped.sets).toHaveLength(3)
    expect(swapped.sets[0]).toEqual({ type: 'work', reps: 8, done: false })
  })

  test('trocar no meio: as séries feitas ficam no original, as que faltam vão para o novo (mesmo bi-set)', () => {
    let session = setSetDone(start(), 1, 0, true, { now: NOW })
    const result = swapExercise(session, 1, { id: 'cable-fly', ...fly, name: 'Crossover' }, { makeId: () => 'iNew' })
    session = result.session
    expect(result.index).toBe(2)
    expect(session.exercises).toHaveLength(4)
    expect(session.exercises[1].sets).toHaveLength(1)
    expect(session.exercises[2]).toMatchObject({ itemId: 'iNew', exerciseId: 'cable-fly', groupId: 'g1' })
    expect(session.exercises[2].sets).toHaveLength(1)
  })

  test('o original vai para o banco só como nome, que é o que a regra aceita', () => {
    const { session } = swapExercise(start(), 0, { id: 'dumbbell-bench', ...bench, name: 'Supino com halteres' })
    expect(sanitizeExercise(session.exercises[0]).swappedFrom).toBe('Supino reto com barra')
    // Troca feita pelo assistente, ou por versão antiga ainda na fila do aparelho, traz { exerciseId, name }.
    const saved = (swappedFrom) => sanitizeExercise({ ...session.exercises[0], swappedFrom })
    expect(saved({ exerciseId: 'bench', name: 'Supino reto com barra' }).swappedFrom).toBe('Supino reto com barra')
    expect(saved('x'.repeat(140)).swappedFrom).toHaveLength(100)
    for (const empty of [undefined, null, '', {}, { exerciseId: 'bench' }]) expect('swappedFrom' in saved(empty)).toBe(false)
  })

  test('exercício extra no fim, com o esquema padrão', () => {
    const { session, index } = addExercise(start(), { id: 'curl', ...bench, name: 'Rosca direta', group: 'Bíceps' }, { makeId: () => 'iX' })
    expect(index).toBe(3)
    expect(session.exercises[3]).toMatchObject({ itemId: 'iX', exerciseId: 'curl', target: { sets: 3, repMin: 8, repMax: 12, restSec: 90 } })
  })
})

describe('concluir', () => {
  function done(session, index, setIndex, patch = {}) {
    return setSetDone(updateSet(session, index, setIndex, patch), index, setIndex, true, { now: NOW + 60_000 })
  }

  test('status, fim, duração, totais, músculos, recordes e comparação', () => {
    let session = start({ bench: lastBench })
    session = done(session, 0, 0)
    session = done(session, 0, 1, { weightKg: 45 })
    session = done(session, 2, 0)
    const previous = { id: 's0', date: '2026-10-08', volumeKg: 300, durationSec: 3600, sets: 2, reps: 16 }
    const finished = finishSession(session, {
      now: NOW + 3_000_000,
      durationSec: 3000.4,
      note: '  ombro   ok ',
      bestById: { bench: { weightKg: 42.5, reps: 8, volumeKg: 680, e1rm: 60 } },
      previous,
    })
    expect(finished).toMatchObject({ status: 'done', finishedAt: NOW + 3_000_000, durationSec: 3000, note: 'ombro ok', previous })
    expect(finished.totals).toEqual({ volumeKg: 360, sets: 2, reps: 8, durationSec: 45 })
    expect(finished.muscles).toEqual(['chest', 'abs'])
    expect(finished.prs.map((pr) => pr.kind)).toEqual(['weight'])
    expect(compareWithPrevious(finished)).toEqual({
      date: '2026-10-08',
      volume: { now: 360, before: 300, diff: 60, pct: 20 },
      duration: { now: 3000, before: 3600, diff: -600, pct: -16.7 },
      sets: { now: 2, before: 2, diff: 0, pct: 0 },
    })
    expect(sessionHighlight(finished)).toMatchObject({ type: 'record', name: 'Supino reto com barra', record: { kind: 'weight', value: 45 } })
  })

  test('retroativa sem duração; sem recorde, o destaque é o exercício de mais volume', () => {
    let session = createSession({ program, day: program.days[0], date: '2026-10-14', retro: true, now: NOW })
    session = done(session, 0, 0)
    const finished = finishSession(session, { now: NOW, durationSec: null, bestById: {} })
    expect(finished.durationSec).toBeNull()
    expect(finished.previous).toBeUndefined()
    expect(compareWithPrevious(finished)).toBeNull()
    expect(sessionHighlight(finished)).toEqual({ type: 'volume', exerciseId: 'bench', name: 'Supino reto com barra', volumeKg: 320 })
  })

  test('exercício repetido na sessão soma as séries no mesmo exerciseStats', () => {
    let { session } = addExercise(start(), { id: 'bench', ...bench }, { makeId: () => 'iX' })
    session = done(session, 0, 0)
    session = done(session, 3, 0)
    const grouped = exercisesById(session).get('bench')
    expect(grouped.sets.filter((set) => set.done)).toHaveLength(2)
    expect(sessionMuscles(session.exercises)).toEqual(['chest'])
  })

  test('recalcular só alguns exercícios mantém os selos dos outros (conserto do resumo pendente)', () => {
    let session = start()
    session = done(session, 0, 0, { weightKg: 50 })
    session = done(session, 2, 0, { durationSec: 90 })
    session = withRecords(session, { bench: { weightKg: 42.5, reps: 8, volumeKg: 9999, e1rm: 99 } })
    expect(session.prs).toEqual([{ exerciseId: 'bench', kind: 'weight', value: 50, before: 42.5 }])
    const repaired = withRecords(session, { plank: { durationSec: 60 } }, ['plank'])
    expect(repaired.prs).toEqual([
      { exerciseId: 'bench', kind: 'weight', value: 50, before: 42.5 },
      { exerciseId: 'plank', kind: 'duration', value: 90, before: 60 },
    ])
    expect(repaired.exercises[0].sets[0].pr).toEqual(['weight'])
    expect(repaired.exercises[2].sets[0].pr).toEqual(['duration'])
  })

  test('recorde contado uma vez quando o exercício aparece duas vezes', () => {
    let { session } = addExercise(start(), { id: 'bench', ...bench }, { makeId: () => 'iX' })
    session = done(session, 0, 0, { weightKg: 50 })
    session = done(session, 3, 0, { weightKg: 52.5 })
    const scored = withRecords(session, { bench: { weightKg: 42.5, reps: 8, volumeKg: 2000, e1rm: 90 } })
    expect(scored.prs).toEqual([{ exerciseId: 'bench', kind: 'weight', value: 52.5, before: 42.5 }])
    expect(scored.exercises[0].sets[0].pr).toEqual(['weight'])
    expect(scored.exercises[3].sets[0].pr).toEqual(['weight'])
  })
})
