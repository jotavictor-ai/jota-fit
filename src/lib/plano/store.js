// Leitura do plano atual em entitlements/{uid}, com cache local primeiro (offline-first).
// Documento ausente = plano 'gratis'. Erro de leitura nunca bloqueia recursos antigos (ver acesso.js).
import { doc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { readCacheFirst } from '@/lib/reads'

export const PLAN_LABELS = Object.freeze({
  gratis: 'Grátis',
  pro: 'Pro',
  equipe: 'Equipe',
})

const VALID_PLANS = new Set(Object.keys(PLAN_LABELS))

export function normalizarPlano(valor) {
  return typeof valor === 'string' && VALID_PLANS.has(valor) ? valor : 'gratis'
}

export function entitlementKey(uid) {
  return ['entitlement', uid]
}

function toPlan(snap) {
  if (!snap || !snap.exists()) return 'gratis'
  return normalizarPlano(snap.data()?.plan)
}

export async function getEntitlementPlan(uid, onServer) {
  const ref = doc(db, 'entitlements', uid)
  const snap = await readCacheFirst(ref, onServer && ((fresh) => onServer(toPlan(fresh))))
  return toPlan(snap)
}
