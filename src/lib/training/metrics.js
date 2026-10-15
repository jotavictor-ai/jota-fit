// Números da série e do exercício (sem Firebase), testados em metrics.test.js.
// Aquecimento não conta em volume, séries, reps nem recorde. e1RM (Epley) só em trabalho/falha até 12 reps.

export const SET_TYPES = ['work', 'warmup', 'drop', 'failure']

export const SET_TYPE_LABELS = {
  work: 'Trabalho',
  warmup: 'Aquecimento',
  drop: 'Drop-set',
  failure: 'Até a falha',
}

// Toque no tipo: trabalho → aquecimento → drop → falha → trabalho.
export function nextSetType(type) {
  const index = SET_TYPES.indexOf(type)
  return SET_TYPES[(index + 1) % SET_TYPES.length]
}

const E1RM_MAX_REPS = 12

const round2 = (value) => Math.round(value * 100) / 100

export function counts(set) {
  return Boolean(set?.done) && set.type !== 'warmup'
}

const positive = (value) => (typeof value === 'number' && value > 0 ? value : 0)

// Epley: carga × (1 + reps/30).
export function epley(weightKg, reps) {
  return round2(weightKg * (1 + reps / 30))
}

export function setE1rm(set) {
  if (!counts(set) || (set.type !== 'work' && set.type !== 'failure')) return null
  const weight = positive(set.weightKg)
  const reps = positive(set.reps)
  if (!weight || !reps || reps > E1RM_MAX_REPS) return null
  return epley(weight, reps)
}

export function setVolume(set) {
  if (!counts(set)) return 0
  return positive(set.weightKg) * positive(set.reps)
}

// Resumo das séries feitas de um exercício (uma sessão): o que vai para o histórico e para os recordes.
export function summarizeSets(sets) {
  let topWeightKg = 0
  let topReps = 0
  let maxReps = 0
  let volumeKg = 0
  let e1rm = 0
  let topDurationSec = 0
  let topDistanceM = 0
  let count = 0
  let reps = 0
  let durationSec = 0
  for (const set of sets ?? []) {
    if (!counts(set)) continue
    count += 1
    const weight = positive(set.weightKg)
    const setReps = positive(set.reps)
    reps += setReps
    volumeKg += weight * setReps
    if (setReps > 0 && (weight > topWeightKg || (weight === topWeightKg && setReps > topReps))) {
      topWeightKg = weight
      topReps = setReps
    }
    maxReps = Math.max(maxReps, setReps)
    e1rm = Math.max(e1rm, setE1rm(set) ?? 0)
    topDurationSec = Math.max(topDurationSec, positive(set.durationSec))
    durationSec += positive(set.durationSec)
    topDistanceM = Math.max(topDistanceM, positive(set.distanceM))
  }
  return {
    sets: count,
    reps,
    volumeKg: round2(volumeKg),
    topWeightKg,
    // Sem carga (peso corporal): a melhor série é a de mais reps.
    topReps: topWeightKg > 0 ? topReps : maxReps,
    e1rm: round2(e1rm),
    topDurationSec,
    topDistanceM,
    durationSec,
  }
}

// Totais da sessão inteira.
export function sessionTotals(exercises) {
  const totals = { volumeKg: 0, sets: 0, reps: 0, durationSec: 0 }
  for (const exercise of exercises ?? []) {
    const summary = summarizeSets(exercise.sets)
    totals.volumeKg += summary.volumeKg
    totals.sets += summary.sets
    totals.reps += summary.reps
    totals.durationSec += summary.durationSec
  }
  totals.volumeKg = round2(totals.volumeKg)
  return totals
}

// Melhor série feita (mais pesada; empate = mais reps; sem carga = mais reps; tempo/distância = maior).
// Séries do histórico não têm `done` (só as feitas são guardadas); na sessão, só conta a marcada.
export function topSet(sets) {
  let best = null
  for (const set of sets ?? []) {
    if (set.type === 'warmup' || set.done === false) continue
    const score = [positive(set.weightKg), positive(set.reps), positive(set.durationSec), positive(set.distanceM)]
    if (!best || compareScore(score, best.score) > 0) best = { set, score }
  }
  return best?.set ?? null
}

function compareScore(a, b) {
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}
