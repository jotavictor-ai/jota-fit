// Totais do dia e progresso contra a meta (sem Firebase), testado em totals.test.js.
// Porte de sumTotals da Praxis: kcal inteiras, macros com 1 casa.
import { MACROS, round1 } from './quantity.js'

export const EMPTY_TOTALS = Object.freeze({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 })

export function sumTotals(items = []) {
  const totals = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
  for (const item of items) {
    for (const key of MACROS) {
      const value = Number(item?.[key])
      if (Number.isFinite(value) && value > 0) totals[key] += value
    }
  }
  return {
    kcal: Math.round(totals.kcal),
    proteinG: round1(totals.proteinG),
    carbsG: round1(totals.carbsG),
    fatG: round1(totals.fatG),
    fiberG: round1(totals.fiberG),
  }
}

// Meta do perfil no formato do dia (goalSnapshot). Sem perfil: null.
export function goalOf(profile) {
  if (!profile || !(profile.targetKcal > 0)) return null
  return {
    kcal: profile.targetKcal,
    proteinG: profile.targetProteinG ?? 0,
    carbsG: profile.targetCarbsG ?? 0,
    fatG: profile.targetFatG ?? 0,
    fiberG: profile.targetFiberG ?? 0,
    waterMl: profile.targetWaterMl ?? 0,
  }
}

// Consumido contra a meta: fração para o anel (0 a 1) e quanto falta ou passou.
// Sem meta (ou meta zero): ratio null, o anel não aparece (só dado real).
export function progress(consumed, target) {
  const value = Math.max(0, consumed ?? 0)
  if (!(target > 0)) return { value, target: null, ratio: null, left: null, over: 0 }
  return {
    value,
    target,
    ratio: Math.min(1, value / target),
    left: Math.max(0, target - value),
    over: Math.max(0, value - target),
  }
}
