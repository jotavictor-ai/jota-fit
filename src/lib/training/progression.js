// Progressão por faixa (Força 5 a 8, Músculo 8 a 12), sem Firebase.
// Regra: bateu o topo da faixa (repMax) em todas as séries de trabalho da última sessão com carga > 0
// -> sugere +2,5 kg sobre a última carga na próxima sessão (editável, nunca automática).

export const LOAD_STEP_KG = 2.5
export const MAX_LOAD_KG = 999

export function loadProgression({ target, lastSets, tracking, block } = {}) {
  if (block !== 'forca' && block !== 'musculo') return null
  if (tracking !== 'weight_reps') return null
  const repMax = target?.repMax
  const targetSets = Math.max(1, target?.sets ?? 1)
  if (typeof repMax !== 'number' || repMax <= 0) return null
  const work = (lastSets ?? []).filter((set) => set.type !== 'warmup')
  if (work.length < targetSets) return null
  const allHitTop = work.every(
    (set) => typeof set.reps === 'number' && set.reps >= repMax && typeof set.weightKg === 'number' && set.weightKg > 0,
  )
  if (!allHitTop) return null
  const lastWeightKg = Math.max(...work.map((set) => set.weightKg))
  const nextWeightKg = Math.min(MAX_LOAD_KG, Math.round((lastWeightKg + LOAD_STEP_KG) * 4) / 4)
  if (nextWeightKg <= lastWeightKg) return null
  return {
    lastWeightKg,
    nextWeightKg,
    stepKg: Math.round((nextWeightKg - lastWeightKg) * 4) / 4,
    repMin: target.repMin ?? repMax,
    repMax,
    sets: targetSets,
  }
}
