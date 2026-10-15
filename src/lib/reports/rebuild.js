// Recálculo dos resumos (sem Firebase), testado em rebuild.test.js e usado por scripts/rebuild-stats.mjs.
// A partir dos documentos de um usuário, refaz stats/training, stats/reports e stats/nutrition com as mesmas
// funções que o app usa ao concluir sessão e lançar comida, em ordem cronológica: o resultado é o que o app
// teria gravado aos poucos. Idempotente: resumo já igual não é gravado (rodar de novo não muda nada).
import { goalOf } from '../food/totals.js'
import { applyToTrainingStats, emptyTrainingStats } from '../training/stats.js'
import { buildNutritionStats } from './nutrition.js'
import { buildReports } from './training.js'

const chronological = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.startedAt ?? 0) - (b.startedAt ?? 0))

// sessions: [{ id, ...dados, startedAt em ms }]; foodDays: [{ date, items, goalSnapshot }]; programs:
// [{ id, days }]; profile: nutrition/profile (a meta vigente, para o dia que não guardou a dele).
export function rebuildStats({ sessions = [], foodDays = [], programs = [], profile = null, today }) {
  const done = sessions.filter((session) => session.status === 'done').sort(chronological)
  const daysOf = new Map(programs.map((program) => [program.id, (program.days ?? []).length]))
  let training = null
  for (const session of done) training = applyToTrainingStats(training, session, today, { programDays: daysOf.get(session.programId) })
  return {
    sessions: done.length,
    training: training ?? emptyTrainingStats(today),
    reports: buildReports(done),
    nutrition: buildNutritionStats(foodDays, { today, goal: goalOf(profile) }),
  }
}

// JSON com as chaves em ordem (sem updatedAt e sem undefined): compara documento lido com o calculado.
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((key) => key !== 'updatedAt' && value[key] !== undefined)
      .sort()
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value ?? null)
}

export function sameDoc(a, b) {
  return canonical(a) === canonical(b)
}

function changedKeys(before, after) {
  if (!before) return null
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => key !== 'updatedAt' && canonical(before[key]) !== canonical(after[key])).sort()
}

// O que gravar: [{ path, data, changed }] (changed = chaves que mudam; null = documento novo). Quem não tem
// treino nem resumo não ganha documento vazio. `existing`: { training, reports, nutrition } lidos.
export function planRebuild({ existing = {}, ...input }) {
  const next = rebuildStats(input)
  const writes = []
  const skipped = {}
  const plan = [
    ['training', next.training, next.sessions > 0],
    ['reports', next.reports, next.sessions > 0],
    ['nutrition', next.nutrition, Object.keys(next.nutrition.days).length > 0],
  ]
  for (const [name, data, hasData] of plan) {
    const before = existing[name] ?? null
    if (!before && !hasData) skipped[name] = 'vazio'
    else if (before && sameDoc(before, data)) skipped[name] = 'igual'
    else writes.push({ path: `stats/${name}`, data, changed: changedKeys(before, data) })
  }
  return { writes, skipped, next }
}
