// Recordes pessoais (PR), sem Firebase: testados em records.test.js.
// Só contra o melhor de antes da sessão. Primeira vez no exercício estabelece a marca, não é recorde.
// Cada série que bateu uma marca naquele momento ganha `pr: [tipos]`; o melhor sobe dentro da sessão.
// Volume é do exercício na sessão: entra nos recordes, sem selo em série.
import { assistLoad, assistValue, cleanAssist, frontierBest } from './assist.js'
import { counts, setE1rm, setVolume } from './metrics.js'

export const PR_KINDS = ['weight', 'reps', 'volume', 'e1rm', 'duration', 'distance']

export const PR_LABELS = {
  weight: 'Carga',
  reps: 'Repetições',
  volume: 'Volume',
  e1rm: '1RM estimado',
  duration: 'Tempo',
  distance: 'Distância',
}

const positive = (value) => (typeof value === 'number' && value > 0 ? value : 0)
const round2 = (value) => Math.round(value * 100) / 100

export function withoutPr(set) {
  if (!('pr' in set)) return set
  const copy = { ...set }
  delete copy.pr
  return copy
}

// `bestBefore` = best do exerciseStats antes da sessão (null = nunca fez).
// Devolve as séries com `pr` e os recordes: [{ kind, value, before, weightKg? }] (um por tipo, o maior).
export function markRecords(sets, bestBefore) {
  const clean = (sets ?? []).map(withoutPr)
  if (!bestBefore) return { sets: clean, records: [] }

  const before = {
    weightKg: positive(bestBefore.weightKg),
    reps: positive(bestBefore.reps),
    volumeKg: positive(bestBefore.volumeKg),
    e1rm: positive(bestBefore.e1rm),
    durationSec: positive(bestBefore.durationSec),
    distanceM: positive(bestBefore.distanceM),
  }
  const running = { ...before }
  // Marca por assistência: sem ela (exercício nunca feito com elástico), a primeira série assistida só marca.
  const hasFrontier = Boolean(bestBefore.assist)
  const frontier = { ...(bestBefore.assist ?? {}) }
  const found = {}
  let volume = 0
  let volumeBroken = false

  const out = clean.map((set) => {
    if (!counts(set)) return set
    const kinds = []
    const weight = positive(set.weightKg)
    const reps = positive(set.reps)
    // Com elástico, o recorde de repetição/tempo é pela fronteira de assistência (assist.js), não pelo número cru.
    // Série sem elástico num exercício que já tem a marca por assistência também é medida por ela (ajuda zero).
    const load = assistLoad(set)
    const assisted = load > 0 || (hasFrontier && weight === 0)
    const result = assistValue(set)
    if (assisted && hasFrontier && result > frontierBest(frontier, load)) {
      const kind = positive(set.reps) > 0 ? 'reps' : 'duration'
      kinds.push(kind)
      found[kind] = { kind, value: result, before: frontierBest(bestBefore.assist, load), assist: cleanAssist(set.assist) }
      if (weight > 0) found[kind].weightKg = weight
    }
    if (result > 0) frontier[load] = Math.max(frontier[load] ?? 0, result)

    // Carga: mais pesado que tudo antes (com pelo menos 1 repetição).
    if (before.weightKg > 0 && reps > 0 && weight > running.weightKg) {
      kinds.push('weight')
      running.weightKg = weight
      found.weight = { kind: 'weight', value: weight, before: before.weightKg }
    }
    // Repetições: mais reps na carga do recorde de antes (sem carga: mais reps numa série).
    if (!assisted && before.reps > 0 && weight === before.weightKg && reps > running.reps) {
      kinds.push('reps')
      running.reps = reps
      found.reps = { kind: 'reps', value: reps, before: before.reps, weightKg: weight }
    }
    const estimate = setE1rm(set)
    if (before.e1rm > 0 && estimate != null && estimate > running.e1rm) {
      kinds.push('e1rm')
      running.e1rm = estimate
      found.e1rm = { kind: 'e1rm', value: estimate, before: before.e1rm }
    }
    // Volume do exercício na sessão: recorde do exercício (vai para o resumo), não de uma série.
    volume += setVolume(set)
    if (before.volumeKg > 0 && !volumeBroken && volume > before.volumeKg) volumeBroken = true
    // Tempo é recorde no exercício por tempo; na corrida (distância), mais tempo é mais lento.
    const duration = positive(set.distanceM) > 0 ? 0 : positive(set.durationSec)
    if (!assisted && before.durationSec > 0 && duration > running.durationSec) {
      kinds.push('duration')
      running.durationSec = duration
      found.duration = { kind: 'duration', value: duration, before: before.durationSec }
    }
    const distance = positive(set.distanceM)
    if (before.distanceM > 0 && distance > running.distanceM) {
      kinds.push('distance')
      running.distanceM = distance
      found.distance = { kind: 'distance', value: distance, before: before.distanceM }
    }
    return kinds.length ? { ...set, pr: kinds } : set
  })

  if (volumeBroken) found.volume = { kind: 'volume', value: round2(volume), before: before.volumeKg }
  const records = PR_KINDS.filter((kind) => found[kind]).map((kind) => found[kind])
  return { sets: out, records }
}
