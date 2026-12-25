// Sessão de treino em memória (sem Firebase), testada em session.test.js.
// Horários em ms aqui; a camada do Firestore converte para Timestamp. Cada função devolve uma sessão nova.
import { isTrainingBlock } from '../program/blocks.js'
import { clamp, cleanText, defaultsFor, newId, snapshotOf } from '../program/model.js'
import { sessionTotals, summarizeSets } from './metrics.js'
import { copyAssist } from './assist.js'
import { fieldsFor, nextSet, prefillSets, targetOf } from './prefill.js'
import { markRecords, withoutPr } from './records.js'

export const SESSION_LIMITS = {
  exercises: 40,
  sets: 20,
  weightKg: [0, 999],
  reps: [0, 999],
  durationSec: [0, 36000],
  distanceM: [0, 200000],
  note: 280,
  sessionSec: 86400,
}

// O snapshot do exercício vai sem o passo a passo (a sessão só precisa do nome e do desenho).
export function exerciseSnapshot(ex) {
  const copy = { ...ex }
  delete copy.steps
  return copy
}

function sessionExercise({ itemId, exerciseId, ex, target, groupId, block, lastSets }) {
  const exercise = {
    itemId,
    exerciseId,
    ex: exerciseSnapshot(ex),
    target,
    sets: prefillSets(target, lastSets, ex.tracking, { block }),
  }
  if (groupId) exercise.groupId = groupId
  if (isTrainingBlock(block)) exercise.block = block
  return exercise
}

// Sessão nova a partir do dia do programa. `statsById`: exerciseStats já lidos (para preencher as séries).
export function createSession({ program, day, statsById = {}, date, retro = false, now }) {
  return {
    programId: program.id,
    programName: program.name,
    dayId: day.id,
    dayName: day.name,
    status: 'active',
    startedAt: now,
    date,
    retro,
    exercises: (day.items ?? []).slice(0, SESSION_LIMITS.exercises).map((item) =>
      sessionExercise({
        itemId: item.id,
        exerciseId: item.exerciseId,
        ex: item.ex,
        target: targetOf(item),
        groupId: item.groupId,
        block: item.block,
        lastSets: statsById[item.exerciseId]?.last?.sets,
      }),
    ),
    totals: { volumeKg: 0, sets: 0, reps: 0, durationSec: 0 },
    prs: [],
    muscles: [],
  }
}

// ---------- séries ----------

const STEP = { weightKg: 0.25, reps: 1, durationSec: 1, distanceM: 1 }

function cleanValue(field, value) {
  const number = typeof value === 'string' ? Number(value.replace(',', '.')) : value
  if (typeof number !== 'number' || !Number.isFinite(number)) return null
  const step = STEP[field]
  return clamp(Math.round(number / step) * step, SESSION_LIMITS[field])
}

// Série pronta para gravar: tipo válido, só os campos do registro, números no intervalo, nada undefined.
// Elástico (`assist`) e altura (`height`) são opcionais e só vão com valor conhecido (assist.js).
export function sanitizeSet(set, tracking) {
  const type = ['work', 'warmup', 'drop', 'failure'].includes(set.type) ? set.type : 'work'
  const clean = { type }
  for (const field of fieldsFor(tracking)) {
    const value = cleanValue(field, set[field])
    if (value != null) clean[field] = value
  }
  copyAssist(set, clean)
  clean.done = Boolean(set.done)
  if (clean.done && typeof set.doneAt === 'number') clean.doneAt = set.doneAt
  if (clean.done && Array.isArray(set.pr) && set.pr.length) clean.pr = [...set.pr]
  return clean
}

// Nome do exercício que saiu na troca. A regra só guarda texto; troca feita pelo assistente traz { exerciseId, name }.
export function swappedName({ swappedFrom }) {
  const name = typeof swappedFrom === 'string' ? swappedFrom : swappedFrom?.name
  return typeof name === 'string' ? name.slice(0, 100) : ''
}

export function sanitizeExercise(exercise) {
  const tracking = exercise.ex?.tracking ?? 'reps'
  const clean = {
    itemId: exercise.itemId,
    exerciseId: exercise.exerciseId,
    ex: exercise.ex,
    target: exercise.target,
    sets: (exercise.sets ?? []).slice(0, SESSION_LIMITS.sets).map((set) => sanitizeSet(set, tracking)),
  }
  if (exercise.groupId) clean.groupId = exercise.groupId
  if (isTrainingBlock(exercise.block)) clean.block = exercise.block
  if (exercise.skipped) clean.skipped = true
  const swappedFrom = swappedName(exercise)
  if (swappedFrom) clean.swappedFrom = swappedFrom
  return clean
}

export function sanitizeExercises(exercises) {
  return (exercises ?? []).slice(0, SESSION_LIMITS.exercises).map(sanitizeExercise)
}

function mapExercise(session, index, update) {
  return { ...session, exercises: session.exercises.map((exercise, i) => (i === index ? update(exercise) : exercise)) }
}

function mapSet(session, index, setIndex, update) {
  return mapExercise(session, index, (exercise) => ({
    ...exercise,
    sets: exercise.sets.map((set, i) => (i === setIndex ? update(set) : set)),
  }))
}

// Marcar/desmarcar uma série. Os selos de recorde são recalculados com `bestById`.
export function setSetDone(session, index, setIndex, done, { now, bestById } = {}) {
  const next = mapSet(session, index, setIndex, (set) => {
    const updated = { ...withoutPr(set), done }
    if (done) updated.doneAt = now
    else delete updated.doneAt
    return updated
  })
  return withRecords(next, bestById)
}

export function updateSet(session, index, setIndex, patch, { bestById } = {}) {
  const next = mapSet(session, index, setIndex, (set) => ({ ...set, ...patch }))
  return withRecords(next, bestById)
}

export function addSet(session, index) {
  return mapExercise(session, index, (exercise) => {
    if (exercise.sets.length >= SESSION_LIMITS.sets) return exercise
    return { ...exercise, sets: [...exercise.sets, nextSet(exercise.sets, exercise.target, exercise.ex.tracking)] }
  })
}

export function removeSet(session, index, setIndex, { bestById } = {}) {
  const next = mapExercise(session, index, (exercise) => ({ ...exercise, sets: exercise.sets.filter((_, i) => i !== setIndex) }))
  return withRecords(next, bestById)
}

export function setSkipped(session, index, skipped) {
  return mapExercise(session, index, (exercise) => {
    const copy = { ...exercise }
    if (skipped) copy.skipped = true
    else delete copy.skipped
    return copy
  })
}

// ---------- trocar e adicionar exercício ----------

function catalogTarget(exercise, original) {
  // Mesmo esquema da prescrição (séries, faixa, descanso); a carga era de outro exercício e não vem junto.
  const defaults = defaultsFor(exercise)
  const base = original ? { ...original } : { ...defaults }
  delete base.loadKg
  if (exercise.tracking === 'duration' && base.durationSec == null) base.durationSec = defaults.durationSec ?? 30
  if (exercise.tracking === 'distance' && base.distanceM == null) base.distanceM = defaults.distanceM ?? 1000
  if ((exercise.tracking === 'reps' || exercise.tracking === 'weight_reps') && base.repMin == null) {
    base.repMin = defaults.repMin ?? 8
    base.repMax = defaults.repMax ?? base.repMin
  }
  return base
}

// Aparelho ocupado: troca o exercício. Séries já feitas ficam no original; as que faltam vão para o novo.
// Devolve { session, index } com a posição do exercício novo.
export function swapExercise(session, index, exercise, { lastSets, makeId = () => newId('i') } = {}) {
  const original = session.exercises[index]
  const doneSets = original.sets.filter((set) => set.done)
  const pendingCount = Math.max(1, original.sets.filter((set) => !set.done && set.type !== 'warmup').length)
  const target = { ...catalogTarget(exercise, original.target), sets: doneSets.length ? pendingCount : original.target.sets }
  const replacement = sessionExercise({
    itemId: doneSets.length ? makeId() : original.itemId,
    exerciseId: exercise.id,
    ex: snapshotOf(exercise),
    target,
    groupId: original.groupId,
    block: original.block,
    lastSets,
  })
  replacement.swappedFrom = original.ex.name
  if (!doneSets.length) {
    return { session: { ...session, exercises: session.exercises.map((item, i) => (i === index ? replacement : item)) }, index }
  }
  const kept = { ...original, sets: doneSets }
  const exercises = [...session.exercises.slice(0, index), kept, replacement, ...session.exercises.slice(index + 1)]
  return { session: { ...session, exercises: exercises.slice(0, SESSION_LIMITS.exercises) }, index: index + 1 }
}

// Exercício extra no fim do treino (com o esquema padrão do tipo de registro).
export function addExercise(session, exercise, { lastSets, makeId = () => newId('i') } = {}) {
  if (session.exercises.length >= SESSION_LIMITS.exercises) return { session, index: session.exercises.length - 1 }
  const ex = snapshotOf(exercise)
  const added = sessionExercise({ itemId: makeId(), exerciseId: exercise.id, ex, target: catalogTarget(exercise, null), lastSets })
  return { session: { ...session, exercises: [...session.exercises, added] }, index: session.exercises.length }
}

// ---------- recordes e conclusão ----------

// Selos de recorde da sessão inteira. Exercício repetido na sessão conta junto (na ordem do treino).
// `only`: recalcula só esses exercícios (os outros ficam com os selos e recordes que já tinham).
export function withRecords(session, bestById = {}, only = null) {
  const groups = new Map()
  session.exercises.forEach((exercise, index) => {
    if (!groups.has(exercise.exerciseId)) groups.set(exercise.exerciseId, [])
    groups.get(exercise.exerciseId).push(index)
  })
  const exercises = [...session.exercises]
  const prs = []
  for (const [exerciseId, indexes] of groups) {
    if (only && !only.includes(exerciseId)) {
      prs.push(...(session.prs ?? []).filter((record) => record.exerciseId === exerciseId))
      continue
    }
    const all = indexes.flatMap((index) => exercises[index].sets)
    const { sets, records } = markRecords(all, bestById?.[exerciseId] ?? null)
    let offset = 0
    for (const index of indexes) {
      const count = exercises[index].sets.length
      exercises[index] = { ...exercises[index], sets: sets.slice(offset, offset + count) }
      offset += count
    }
    for (const record of records) prs.push({ exerciseId, ...record })
  }
  return { ...session, exercises, prs, totals: sessionTotals(exercises) }
}

// Músculos trabalhados: os principais dos exercícios com alguma série feita (fora aquecimento).
export function sessionMuscles(exercises) {
  const muscles = []
  for (const exercise of exercises ?? []) {
    if (!summarizeSets(exercise.sets).sets) continue
    for (const muscle of exercise.ex?.primary ?? []) if (!muscles.includes(muscle)) muscles.push(muscle)
  }
  return muscles
}

export function secondaryMuscles(exercises) {
  const primary = new Set(sessionMuscles(exercises))
  const out = []
  for (const exercise of exercises ?? []) {
    if (!summarizeSets(exercise.sets).sets) continue
    for (const muscle of exercise.ex?.secondary ?? []) if (!primary.has(muscle) && !out.includes(muscle)) out.push(muscle)
  }
  return out
}

export function elapsedSec(session, now) {
  return Math.max(0, Math.round((now - session.startedAt) / 1000))
}

// Sessão concluída: status, fim, duração, totais, recordes, músculos e a comparação com a última do dia.
export function finishSession(session, { now, durationSec, note, bestById, previous }) {
  const scored = withRecords({ ...session, exercises: sanitizeExercises(session.exercises) }, bestById)
  const duration = durationSec == null ? null : clamp(Math.round(durationSec), [0, SESSION_LIMITS.sessionSec])
  const finished = {
    ...scored,
    status: 'done',
    finishedAt: now,
    durationSec: duration,
    muscles: sessionMuscles(scored.exercises),
  }
  const text = cleanText(note).slice(0, SESSION_LIMITS.note)
  if (text) finished.note = text
  else delete finished.note
  if (previous) finished.previous = previous
  else delete finished.previous
  return finished
}

// Exercícios da sessão agrupados por exerciseId, com as séries juntas (para o exerciseStats).
export function exercisesById(session) {
  const map = new Map()
  for (const exercise of session.exercises ?? []) {
    const entry = map.get(exercise.exerciseId)
    if (entry) entry.sets = [...entry.sets, ...exercise.sets]
    else map.set(exercise.exerciseId, { exerciseId: exercise.exerciseId, name: exercise.ex.name, tracking: exercise.ex.tracking, sets: [...exercise.sets] })
  }
  return map
}

// ---------- comparação e destaque (resumo pós-treino) ----------

function delta(now, before) {
  if (before == null || now == null) return null
  const diff = Math.round((now - before) * 100) / 100
  return { now, before, diff, pct: before > 0 ? Math.round((diff / before) * 1000) / 10 : null }
}

// Com a última vez que fez esse mesmo dia: volume e duração (setas e %).
export function compareWithPrevious(session) {
  const previous = session.previous
  if (!previous) return null
  return {
    date: previous.date,
    volume: delta(session.totals?.volumeKg ?? 0, previous.volumeKg ?? 0),
    duration: session.durationSec != null && previous.durationSec != null ? delta(session.durationSec, previous.durationSec) : null,
    sets: delta(session.totals?.sets ?? 0, previous.sets ?? 0),
  }
}

const KIND_WEIGHT = { weight: 6, e1rm: 5, reps: 4, volume: 3, duration: 2, distance: 1 }

// Destaque: o maior recorde (o tipo mais forte e o maior ganho relativo) ou, sem recorde, o exercício de mais volume.
export function sessionHighlight(session) {
  const names = new Map(session.exercises.map((exercise) => [exercise.exerciseId, exercise.ex.name]))
  if (session.prs?.length) {
    const scored = session.prs.map((record) => ({
      record,
      gain: record.before > 0 ? (record.value - record.before) / record.before : 0,
    }))
    scored.sort((a, b) => KIND_WEIGHT[b.record.kind] - KIND_WEIGHT[a.record.kind] || b.gain - a.gain)
    const { record } = scored[0]
    return { type: 'record', exerciseId: record.exerciseId, name: names.get(record.exerciseId) ?? 'Exercício', record }
  }
  let best = null
  for (const [exerciseId, { name, sets }] of exercisesById(session)) {
    const volume = summarizeSets(sets).volumeKg
    if (volume > 0 && (!best || volume > best.volumeKg)) best = { type: 'volume', exerciseId, name, volumeKg: volume }
  }
  return best
}
