// Peso da ficha no histórico: as mesmas funções da tela de peso (weights/{hoje} + stats/body no mesmo
// batch), só quando ainda não há peso de hoje. Sem rede e sem cópia do resumo: erro (nunca recalcula do zero).
import { commitWeight, getBodyStatsFresh } from '@/lib/food/store'
import { applyWeight } from '@/lib/food/weight'
import { shouldRecordWeight } from './model'

export async function recordStartWeight(uid, weightKg, today) {
  const stats = await getBodyStatsFresh(uid)
  if (!shouldRecordWeight(stats, today)) return { skipped: true }
  const entry = { date: today, weightKg, note: null }
  const next = applyWeight(stats, entry)
  return { skipped: false, stats: next, commit: commitWeight(uid, entry, next) }
}
