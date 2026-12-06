// Resumos gravados junto com a sessão (sem Firebase), testados em stats.test.js.
// exerciseStats/{exerciseId}: última vez, melhores marcas e histórico curto (máx. 60 sessões).
// stats/training: última sessão, semana ISO, sequência de semanas, calendário (máx. 12 meses) e recentes.
import { isAlternateProgram } from '../program/alternates.js'
import { assistFrontier, copyAssist, mergeFrontier } from './assist.js'
import { addDays, isoWeekKey, monthKey } from './dates.js'
import { summarizeSets } from './metrics.js'
import { fieldsFor } from './prefill.js'

export const HISTORY_MAX = 60
export const CALENDAR_MONTHS = 12
export const RECENT_MAX = 5
export const LAST_BY_DAY_MAX = 30
export const PROGRAMS_MAX = 5

const round2 = (value) => Math.round(value * 100) / 100

// ---------- exerciseStats ----------

// Séries feitas, compactas (sem `done`, sem PR), só com os campos do tipo de registro (e elástico/altura).
export function compactSets(sets, tracking) {
  const fields = fieldsFor(tracking)
  return (sets ?? [])
    .filter((set) => set.done)
    .map((set) => {
      const out = { type: set.type ?? 'work' }
      for (const field of fields) if (typeof set[field] === 'number') out[field] = set[field]
      return copyAssist(set, out)
    })
}

// Uma linha do histórico do exercício (uma sessão).
export function historyEntry({ sessionId, date, sets, tracking }) {
  const compact = compactSets(sets, tracking)
  const summary = summarizeSets(compact.map((set) => ({ ...set, done: true })))
  const entry = { sessionId, date, volumeKg: summary.volumeKg, sets: compact }
  if (summary.topWeightKg > 0) entry.topWeightKg = summary.topWeightKg
  if (summary.topReps > 0) entry.topReps = summary.topReps
  if (summary.e1rm > 0) entry.e1rm = summary.e1rm
  if (summary.topDurationSec > 0) entry.topDurationSec = summary.topDurationSec
  if (summary.topDistanceM > 0) entry.topDistanceM = summary.topDistanceM
  return entry
}

// Alguma série que conta (fora aquecimento) foi feita?
export function hasCountedSets(entry) {
  return entry.sets.some((set) => set.type !== 'warmup')
}

function bestOfEntry(entry) {
  const best = {
    weightKg: entry.topWeightKg ?? 0,
    reps: entry.topReps ?? 0,
    volumeKg: entry.volumeKg ?? 0,
    e1rm: entry.e1rm ?? 0,
    durationSec: entry.topDurationSec ?? 0,
    distanceM: entry.topDistanceM ?? 0,
  }
  // Marca por assistência (assist.js): só quando a sessão teve série com elástico.
  const assist = assistFrontier(entry.sets)
  if (assist) best.assist = assist
  return best
}

// Junta duas marcas (por tipo, a maior; repetições andam junto com a carga do recorde).
function mergeBest(a, b, dateA, dateB) {
  const best = { dates: {} }
  const take = (kind, fromB) => {
    best[kind] = fromB ? b[kind] : a[kind]
    const date = fromB ? dateB?.[kind] : dateA?.[kind]
    if (best[kind] > 0 && date) best.dates[kind] = date
  }
  // carga + reps na carga
  const weightFromB = b.weightKg > a.weightKg || (b.weightKg === a.weightKg && b.reps > a.reps)
  take('weightKg', weightFromB)
  take('reps', weightFromB)
  for (const kind of ['volumeKg', 'e1rm', 'durationSec', 'distanceM']) take(kind, b[kind] > a[kind])
  // Marca por assistência: começa na primeira sessão com elástico. Sessão depois dela sem elástico entra como
  // ajuda zero (a melhor série sem carga dela).
  let assist = mergeFrontier(a.assist, b.assist)
  if (a.assist && !b.assist && !(b.weightKg > 0)) {
    const free = Math.max(b.reps ?? 0, b.durationSec ?? 0)
    if (free > 0) assist = { ...assist, 0: Math.max(assist['0'] ?? 0, free) }
  }
  if (assist) best.assist = assist
  return best
}

const ZERO = { weightKg: 0, reps: 0, volumeKg: 0, e1rm: 0, durationSec: 0, distanceM: 0 }

function datesFor(entry) {
  return Object.fromEntries(['weightKg', 'reps', 'volumeKg', 'e1rm', 'durationSec', 'distanceM'].map((kind) => [kind, entry.date]))
}

export function bestFromEntries(entries) {
  let best = { ...ZERO, dates: {} }
  for (const entry of entries) best = mergeBest(best, bestOfEntry(entry), best.dates, datesFor(entry))
  return best
}

// Ordem cronológica estável: por data; no mesmo dia, quem entrou depois fica depois.
function insertChronological(history, entry) {
  const index = history.findIndex((item) => item.date > entry.date)
  if (index < 0) return [...history, entry]
  return [...history.slice(0, index), entry, ...history.slice(index)]
}

function lastOf(history) {
  const latest = history.at(-1)
  return latest ? { sessionId: latest.sessionId, date: latest.date, sets: latest.sets } : null
}

// Soma uma sessão ao resumo do exercício. Sem série feita, nada muda (devolve `prev`).
export function applyToExerciseStats(prev, { sessionId, date, name, sets, tracking }) {
  const entry = historyEntry({ sessionId, date, sets, tracking })
  if (!entry.sets.length) return prev
  const base = prev?.history?.some((item) => item.sessionId === sessionId) ? removeFromExerciseStats(prev, sessionId) : prev
  const history = insertChronological(base?.history ?? [], entry).slice(-HISTORY_MAX)
  const previousBest = base?.best ? { ...ZERO, ...base.best } : { ...ZERO, dates: {} }
  const best = mergeBest(previousBest, bestOfEntry(entry), previousBest.dates, datesFor(entry))
  return {
    name: (name || base?.name || 'Exercício').slice(0, 80),
    last: lastOf(history),
    best,
    history,
    count: (base?.count ?? 0) + 1,
  }
}

// Tira uma sessão do resumo (excluir ou editar a sessão). null = não sobrou sessão (apagar o documento).
// Histórico completo (count == history.length): recálculo exato a partir dele.
// Histórico cortado em 60: a marca só é recalculada (pela janela das últimas 60) se veio desta sessão.
// Sessão fora do histórico: só conta se foi cortada (mais antiga que a janela); senão nunca entrou
// (ex.: concluída sem rede, resumo ainda pendente) e o resumo fica como está.
export function removeFromExerciseStats(prev, sessionId, date) {
  if (!prev) return null
  const history = prev.history ?? []
  const index = history.findIndex((item) => item.sessionId === sessionId)
  const total = prev.count ?? history.length
  if (index < 0) {
    const trimmed = total > history.length && typeof date === 'string' && history.length > 0 && date < history[0].date
    if (!trimmed) return prev
    return total - 1 > 0 ? { ...prev, count: total - 1 } : null
  }
  const count = Math.max(0, total - 1)
  if (count === 0) return null
  const removed = history[index]
  const remaining = [...history.slice(0, index), ...history.slice(index + 1)]
  const complete = (prev.count ?? history.length) === history.length
  const fromWindow = bestFromEntries(remaining)
  let best
  if (complete) best = fromWindow
  else {
    const stored = { ...ZERO, ...prev.best, dates: { ...(prev.best?.dates ?? {}) } }
    const lost = bestOfEntry(removed)
    best = { ...stored }
    const recompute = (kinds) => {
      for (const kind of kinds) {
        best[kind] = fromWindow[kind]
        if (fromWindow.dates[kind]) best.dates[kind] = fromWindow.dates[kind]
        else delete best.dates[kind]
      }
    }
    if (lost.weightKg > 0 && lost.weightKg === stored.weightKg && lost.reps >= stored.reps) recompute(['weightKg', 'reps'])
    else if (stored.weightKg === 0 && lost.reps > 0 && lost.reps === stored.reps) recompute(['weightKg', 'reps'])
    for (const kind of ['volumeKg', 'e1rm', 'durationSec', 'distanceM']) {
      if (lost[kind] > 0 && lost[kind] === stored[kind]) recompute([kind])
    }
    // Marca por assistência: a sessão tirada tinha elástico, recalcula pela janela guardada.
    if (lost.assist) {
      if (fromWindow.assist) best.assist = fromWindow.assist
      else delete best.assist
    }
  }
  return { name: prev.name, last: lastOf(remaining), best, history: remaining, count }
}

// Marca de antes de uma sessão (para os selos ao editar): as entradas anteriores a ela no histórico.
export function bestBefore(stats, sessionId, date) {
  if (!stats?.history?.length) return null
  const index = stats.history.findIndex((item) => item.sessionId === sessionId)
  const earlier = index >= 0 ? stats.history.slice(0, index) : stats.history.filter((item) => item.date < date)
  return earlier.length ? bestFromEntries(earlier) : null
}

// "Melhor resultado" (padrão FO): a melhor marca do exercício, quando foi e quanto subiu desde a primeira
// sessão do histórico guardado (as últimas 60: a tela diz a data de partida). Sem histórico: null.
export function bestResult(stats, tracking) {
  const best = stats?.best
  const history = stats?.history ?? []
  if (!best || !history.length) return null
  let kind = 'weightKg'
  let top = 'topWeightKg'
  if (tracking === 'duration') [kind, top] = ['durationSec', 'topDurationSec']
  else if (tracking === 'distance') [kind, top] = ['distanceM', 'topDistanceM']
  else if (tracking === 'reps' || !(best.weightKg > 0)) [kind, top] = ['reps', 'topReps']
  const value = best[kind] ?? 0
  if (!(value > 0)) return null
  const first = history.find((entry) => (entry[top] ?? 0) > 0)
  const result = { kind, value, date: best.dates?.[kind] ?? null, from: null }
  if (kind === 'weightKg') result.reps = best.reps ?? 0
  // A marca veio depois da primeira sessão guardada: dá para dizer quanto subiu desde ela.
  if (first && history.length > 1 && (!result.date || result.date > first.date)) {
    result.from = { value: first[top], date: first.date, delta: round2(value - first[top]) }
  }
  return result
}

// Diferença da última vez para a anterior (selo de evolução): na carga, ou na grandeza do registro.
export function lastProgress(stats, tracking) {
  const history = stats?.history ?? []
  const [previous, last] = history.slice(-2)
  if (!last || !previous) return null
  const key =
    tracking === 'duration'
      ? 'topDurationSec'
      : tracking === 'distance'
        ? 'topDistanceM'
        : tracking === 'reps' || !(last.topWeightKg > 0)
          ? 'topReps'
          : 'topWeightKg'
  const now = last[key] ?? 0
  const before = previous[key] ?? 0
  if (!before) return null
  return { key, value: now, before, delta: round2(now - before), pct: round2(((now - before) / before) * 100) }
}

// ---------- stats/training ----------

export function emptyTrainingStats(today) {
  return {
    lastSession: null,
    streakWeeks: 0,
    weekKey: isoWeekKey(today),
    weekSessions: 0,
    weekVolumeKg: 0,
    weekSets: 0,
    calendar: {},
    totalSessions: 0,
    recent: [],
    lastByDay: {},
    programs: {},
  }
}

// O que o Hoje e o histórico mostram de uma sessão concluída.
export function sessionSummary(session) {
  return {
    id: session.id,
    dayId: session.dayId,
    dayName: session.dayName,
    programId: session.programId,
    date: session.date,
    durationSec: session.durationSec ?? null,
    volumeKg: session.totals?.volumeKg ?? 0,
    sets: session.totals?.sets ?? 0,
    reps: session.totals?.reps ?? 0,
    prs: session.prs?.length ?? 0,
  }
}

const lastSessionOf = (summary) => ({
  id: summary.id,
  dayId: summary.dayId,
  dayName: summary.dayName,
  date: summary.date,
  programId: summary.programId,
})

const recentOf = (summary) => ({
  id: summary.id,
  dayId: summary.dayId,
  dayName: summary.dayName,
  date: summary.date,
  programId: summary.programId,
  durationSec: summary.durationSec,
  volumeKg: summary.volumeKg,
  prs: summary.prs,
})

const byDayOf = (summary) => ({
  id: summary.id,
  date: summary.date,
  volumeKg: summary.volumeKg,
  durationSec: summary.durationSec,
  sets: summary.sets,
  reps: summary.reps,
})

export function calendarAdd(calendar, date) {
  const month = monthKey(date)
  const day = date.slice(8, 10)
  const days = calendar?.[month] ?? []
  const next = { ...(calendar ?? {}), [month]: days.includes(day) ? days : [...days, day].sort() }
  const months = Object.keys(next).sort().slice(-CALENDAR_MONTHS)
  return Object.fromEntries(months.map((key) => [key, next[key]]))
}

export function calendarRemove(calendar, date) {
  const month = monthKey(date)
  const day = date.slice(8, 10)
  const days = (calendar?.[month] ?? []).filter((item) => item !== day)
  const next = { ...(calendar ?? {}) }
  if (days.length) next[month] = days
  else delete next[month]
  return next
}

// Comparação do resumo: a última sessão desse mesmo dia do programa, se for de antes desta.
export function previousForDay(trainingStats, session) {
  const previous = trainingStats?.lastByDay?.[session.dayId]
  if (!previous || previous.id === session.id || previous.date > session.date) return null
  return { ...previous }
}

export function trainedOn(calendar, date) {
  return (calendar?.[monthKey(date)] ?? []).includes(date.slice(8, 10))
}

// Para exibição: o dia em curso ainda pode ser treinado. Cada data conta uma vez.
export function trainingDayStreak(calendar, today) {
  const through = trainedOn(calendar, today) ? today : addDays(today, -1)
  let days = 0
  for (let date = through; trainedOn(calendar, date); date = addDays(date, -1)) {
    days += 1
  }
  return { days, through: days ? through : null }
}

// Semanas ISO seguidas com treino, terminando nesta semana (ou na passada: a semana atual ainda não acabou).
// O calendário guarda 12 meses: a sequência conta no máximo até lá.
export function streakWeeks(calendar, today) {
  const weeks = new Set()
  for (const [month, days] of Object.entries(calendar ?? {})) {
    for (const day of days) weeks.add(isoWeekKey(`${month}-${day}`))
  }
  let cursor = today
  if (!weeks.has(isoWeekKey(cursor))) cursor = addDays(cursor, -7)
  let streak = 0
  while (weeks.has(isoWeekKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -7)
  }
  return streak
}

// Contadores da semana sempre da semana de hoje (semana nova zera).
function currentWeek(stats, today) {
  const weekKey = isoWeekKey(today)
  if (stats.weekKey === weekKey) return stats
  return { ...stats, weekKey, weekSessions: 0, weekVolumeKg: 0, weekSets: 0 }
}

function sortRecent(list) {
  // Mais nova primeiro; no mesmo dia, a ordem de entrada (a mais recente já vem na frente).
  return [...list].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

function capByDay(lastByDay) {
  const entries = Object.entries(lastByDay)
  if (entries.length <= LAST_BY_DAY_MAX) return lastByDay
  entries.sort(([, a], [, b]) => (a.date < b.date ? 1 : -1))
  return Object.fromEntries(entries.slice(0, LAST_BY_DAY_MAX))
}

// programs: { [programId]: { days, counts: { [dayId]: sessões }, since, last } } dos 5 programas usados por
// último. Ciclos completos do programa (marco no Hoje) e dias do programa (denominador do painel).
// `days` = quantos dias o programa tem (quem conclui sabe, pelo programa ativo); desconhecido fica null.
function capPrograms(programs) {
  const entries = Object.entries(programs)
  if (entries.length <= PROGRAMS_MAX) return programs
  entries.sort(([, a], [, b]) => (a.last < b.last ? 1 : a.last > b.last ? -1 : 0))
  return Object.fromEntries(entries.slice(0, PROGRAMS_MAX))
}

function addProgramSession(programs, summary, programDays) {
  if (!summary.programId || !summary.dayId || isAlternateProgram(summary.programId)) return programs ?? {}
  const prev = programs?.[summary.programId]
  const counts = { ...(prev?.counts ?? {}) }
  counts[summary.dayId] = (counts[summary.dayId] ?? 0) + 1
  const entry = {
    days: Number.isInteger(programDays) && programDays > 0 ? programDays : (prev?.days ?? null),
    counts,
    lastCompleted: !prev?.lastCompleted || summary.date >= prev.lastCompleted.date ? lastSessionOf(summary) : prev.lastCompleted,
    since: prev?.since && prev.since < summary.date ? prev.since : summary.date,
    last: prev?.last && prev.last > summary.date ? prev.last : summary.date,
  }
  return capPrograms({ ...(programs ?? {}), [summary.programId]: entry })
}

// Excluir: desconta a sessão do dia dela. Começo e fim do programa são refeitos pelas sessões que sobraram
// (as últimas 60; programa com mais que isso fica com o começo que tinha).
function removeProgramSession(programs, removed, remaining) {
  const prev = programs?.[removed.programId]
  if (!prev) return programs ?? {}
  const counts = { ...prev.counts }
  const left = (counts[removed.dayId] ?? 0) - 1
  if (left > 0) counts[removed.dayId] = left
  else delete counts[removed.dayId]
  const next = { ...programs }
  if (!Object.keys(counts).length) {
    delete next[removed.programId]
    return next
  }
  const matching = remaining.filter((item) => item.programId === removed.programId)
  const dates = matching.map((item) => item.date).sort()
  const complete = remaining.length < 60
  next[removed.programId] = {
    ...prev,
    counts,
    ...(prev.lastCompleted?.id === removed.id ? { lastCompleted: matching[0] ? lastSessionOf(matching[0]) : null } : {}),
    since: prev.since === removed.date && dates.length && complete ? dates[0] : prev.since,
    last: prev.last === removed.date && dates.length ? dates.at(-1) : prev.last,
  }
  return next
}

// Soma uma sessão concluída (ao vivo ou retroativa) ao resumo do treino. `programDays`: quantos dias tem o
// programa da sessão (o app passa o do programa ativo; sem ele, fica o que o resumo já sabia).
export function applyToTrainingStats(prev, session, today, { programDays } = {}) {
  const summary = sessionSummary(session)
  const base = currentWeek(prev ?? emptyTrainingStats(today), today)
  const next = { ...base }
  if (isoWeekKey(summary.date) === next.weekKey) {
    next.weekSessions += 1
    next.weekVolumeKg = round2(next.weekVolumeKg + summary.volumeKg)
    next.weekSets += summary.sets
  }
  next.calendar = calendarAdd(base.calendar, summary.date)
  next.totalSessions = (base.totalSessions ?? 0) + 1
  if (!base.lastSession || summary.date >= base.lastSession.date) next.lastSession = lastSessionOf(summary)
  next.recent = sortRecent([recentOf(summary), ...(base.recent ?? []).filter((item) => item.id !== summary.id)]).slice(0, RECENT_MAX)
  const previousOfDay = base.lastByDay?.[summary.dayId]
  next.lastByDay = { ...(base.lastByDay ?? {}) }
  if (!previousOfDay || summary.date >= previousOfDay.date) next.lastByDay[summary.dayId] = byDayOf(summary)
  next.lastByDay = capByDay(next.lastByDay)
  const last = base.lastSession
  const prior = base.programs?.[last?.programId]
  const programs = isAlternateProgram(summary.programId) && prior && !isAlternateProgram(last.programId) &&
    (!prior.lastCompleted || prior.lastCompleted.date <= last.date)
    ? { ...base.programs, [last.programId]: { ...prior, lastCompleted: last } }
    : base.programs
  next.programs = addProgramSession(programs, summary, programDays)
  next.streakWeeks = streakWeeks(next.calendar, today)
  return next
}

// Sessão concluída editada (séries, duração): ajusta semana, recentes e "última do dia" pela diferença.
export function applyEditToTrainingStats(prev, before, after, today) {
  if (!prev) return applyToTrainingStats(null, after, today)
  const old = sessionSummary(before)
  const now = sessionSummary(after)
  const next = currentWeek({ ...prev }, today)
  if (isoWeekKey(now.date) === next.weekKey && prev.weekKey === next.weekKey) {
    next.weekVolumeKg = Math.max(0, round2(next.weekVolumeKg - old.volumeKg + now.volumeKg))
    next.weekSets = Math.max(0, next.weekSets - old.sets + now.sets)
  }
  next.recent = (prev.recent ?? []).map((item) => (item.id === now.id ? recentOf(now) : item))
  next.lastByDay = { ...(prev.lastByDay ?? {}) }
  if (next.lastByDay[now.dayId]?.id === now.id) next.lastByDay[now.dayId] = byDayOf(now)
  next.streakWeeks = streakWeeks(next.calendar, today)
  return next
}

// Excluir uma sessão concluída. `remaining` = as últimas sessões concluídas que sobraram (até 60, mais
// nova primeiro); `sameDayLeft` = sobrou outra sessão concluída na mesma data.
export function removeFromTrainingStats(prev, removed, { remaining, sameDayLeft, today }) {
  const base = currentWeek({ ...(prev ?? emptyTrainingStats(today)) }, today)
  const summaries = remaining.map(sessionSummary)
  const next = { ...base }
  next.totalSessions = Math.max(0, (base.totalSessions ?? 1) - 1)
  next.calendar = sameDayLeft ? { ...base.calendar } : calendarRemove(base.calendar, removed.date)
  next.lastSession = summaries[0] ? lastSessionOf(summaries[0]) : null
  next.recent = summaries.slice(0, RECENT_MAX).map(recentOf)
  next.lastByDay = { ...(base.lastByDay ?? {}) }
  if (next.lastByDay[removed.dayId]?.id === removed.id) {
    const sameDay = summaries.find((item) => item.dayId === removed.dayId)
    if (sameDay) next.lastByDay[removed.dayId] = byDayOf(sameDay)
    else delete next.lastByDay[removed.dayId]
  }
  const week = summaries.filter((item) => isoWeekKey(item.date) === next.weekKey)
  next.weekSessions = week.length
  next.weekVolumeKg = round2(week.reduce((sum, item) => sum + item.volumeKg, 0))
  next.weekSets = week.reduce((sum, item) => sum + item.sets, 0)
  next.programs = removeProgramSession(base.programs, removed, summaries)
  next.streakWeeks = streakWeeks(next.calendar, today)
  return next
}

// O que o Hoje mostra da semana (segunda a domingo), com os contadores zerados se a semana virou.
export function weekOverview(stats, days, today) {
  const weekKey = isoWeekKey(today)
  const fresh = stats?.weekKey === weekKey
  return {
    days: days.map((date) => ({ date, trained: trainedOn(stats?.calendar, date), today: date === today, future: date > today })),
    sessions: fresh ? stats.weekSessions : 0,
    volumeKg: fresh ? stats.weekVolumeKg : 0,
    sets: fresh ? stats.weekSets : 0,
    streak: streakWeeks(stats?.calendar, today),
  }
}
