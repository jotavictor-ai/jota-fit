// Séries novas já preenchidas (sem Firebase), testadas em prefill.test.js.
// Com histórico: a série de trabalho N vem da série de trabalho N da última vez (aquecimentos voltam
// como estavam). Sem histórico: a meta do personal. O número de séries de trabalho é o da prescrição.

import { copyAssist } from './assist.js'
import { loadProgression } from './progression.js'

// Campos que cada tipo de registro guarda na série.
export const SET_FIELDS = {
  weight_reps: ['weightKg', 'reps'],
  reps: ['reps'],
  duration: ['durationSec'],
  distance: ['distanceM', 'durationSec'],
}

export function fieldsFor(tracking) {
  return SET_FIELDS[tracking] ?? SET_FIELDS.reps
}

// Meta do item do programa, guardada na sessão (o programa pode mudar depois).
export function targetOf(item) {
  const target = { sets: item.sets ?? 1, restSec: item.restSec ?? 0 }
  for (const key of ['repMin', 'repMax', 'loadKg', 'durationSec', 'distanceM']) {
    if (typeof item[key] === 'number') target[key] = item[key]
  }
  return target
}

// Valores da série de origem: os números do registro e, se houver, o elástico e a altura da última vez.
function pick(source, tracking) {
  const values = {}
  for (const field of fieldsFor(tracking)) {
    if (typeof source?.[field] === 'number') values[field] = source[field]
  }
  return copyAssist(source, values)
}

// Da meta: carga prescrita e o mínimo da faixa (registrar sem mexer não inventa repetição a mais).
function fromTarget(target, tracking) {
  return pick(
    {
      weightKg: target.loadKg,
      reps: target.repMin ?? target.repMax,
      durationSec: target.durationSec,
      distanceM: target.distanceM,
    },
    tracking,
  )
}

export function prefillSets(target, lastSets, tracking, { block } = {}) {
  const last = lastSets ?? []
  const warmups = last.filter((set) => set.type === 'warmup')
  const work = last.filter((set) => set.type !== 'warmup')
  const sets = warmups.map((set) => ({ type: 'warmup', ...pick(set, tracking), done: false }))
  const count = Math.max(1, target?.sets ?? 1)
  const progression = loadProgression({ target, lastSets: last, tracking, block })
  if (progression) {
    for (let i = 0; i < count; i += 1) {
      sets.push({ type: 'work', weightKg: progression.nextWeightKg, reps: progression.repMin, done: false })
    }
    return sets
  }
  for (let i = 0; i < count; i += 1) {
    const source = work[i] ?? work.at(-1)
    if (source) sets.push({ type: work[i] ? source.type : 'work', ...pick(source, tracking), done: false })
    else sets.push({ type: 'work', ...fromTarget(target ?? {}, tracking), done: false })
  }
  return sets
}

// Série extra ("Adicionar série"): repete a última, como trabalho e por fazer.
export function nextSet(sets, target, tracking) {
  const source = [...(sets ?? [])].reverse().find((set) => set.type !== 'warmup') ?? sets?.at(-1)
  if (source) return { type: 'work', ...pick(source, tracking), done: false }
  return { type: 'work', ...fromTarget(target ?? {}, tracking), done: false }
}
