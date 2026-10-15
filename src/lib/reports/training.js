// Relatórios do treino (sem Firebase), testados em training.test.js.
// stats/reports: cada período (semana ISO, mês e tudo) com sessões, volume, séries, duração das sessões
// cronometradas, recordes e séries por músculo; os treinos de cada dia (nome no calendário) e os recordes
// mais recentes. Gravado no mesmo batch que stats/training ao concluir, editar e excluir sessão
// (training/service.js) e refeito do zero por scripts/rebuild-stats.mjs (buildReports): as duas contas
// passam pelas mesmas funções. Datas são as locais da sessão ('YYYY-MM-DD' no fuso do aparelho).
import { MUSCLES } from '../catalog/muscles.js'
import { addDays, daysBetween, formatDayMonth, formatMonth, isoWeekKey, lastDayOfMonth, monthKey, shiftMonth, weekStart } from '../training/dates.js'
import { summarizeSets } from '../training/metrics.js'

export const WEEKS_MAX = 53
export const MONTHS_MAX = 12
export const RECORDS_MAX = 30
// Um exercício conta 1 série para cada músculo principal e meia para cada secundário.
export const SECONDARY_SHARE = 0.5

const KNOWN = new Set(MUSCLES)
const round2 = (value) => Math.round(value * 100) / 100

export function emptyBucket() {
  return { sessions: 0, volumeKg: 0, sets: 0, durationSec: 0, timed: 0, prs: 0, muscles: {}, direct: {} }
}

export function emptyReports() {
  return { weeks: {}, months: {}, total: emptyBucket(), days: {}, records: [] }
}

// Só as chaves do modelo (o documento lido traz updatedAt; resumo antigo pode faltar alguma).
export function normalizeReports(reports) {
  return {
    weeks: { ...(reports?.weeks ?? {}) },
    months: { ...(reports?.months ?? {}) },
    total: { ...emptyBucket(), ...(reports?.total ?? {}) },
    days: { ...(reports?.days ?? {}) },
    records: [...(reports?.records ?? [])],
  }
}

// ---------- uma sessão ----------

// Séries por músculo: as que contam (feitas, fora aquecimento) de cada exercício, 1 por músculo principal e
// meia por secundário (o mesmo músculo nas duas listas conta como principal). Chaves do mapa muscular.
export function muscleSets(exercises) {
  const out = {}
  for (const exercise of exercises ?? []) {
    const count = summarizeSets(exercise.sets).sets
    if (!count) continue
    const primary = [...new Set(exercise.ex?.primary ?? [])].filter((muscle) => KNOWN.has(muscle))
    for (const muscle of primary) out[muscle] = (out[muscle] ?? 0) + count
    for (const muscle of new Set(exercise.ex?.secondary ?? [])) {
      if (!KNOWN.has(muscle) || primary.includes(muscle)) continue
      out[muscle] = (out[muscle] ?? 0) + count * SECONDARY_SHARE
    }
  }
  return out
}

// Séries diretas: só as do músculo principal de cada exercício (o alerta de músculo esquecido usa estas:
// meia série de panturrilha num agachamento não substitui o exercício de panturrilha).
export function directSets(exercises) {
  const out = {}
  for (const exercise of exercises ?? []) {
    const count = summarizeSets(exercise.sets).sets
    if (!count) continue
    for (const muscle of new Set(exercise.ex?.primary ?? [])) if (KNOWN.has(muscle)) out[muscle] = (out[muscle] ?? 0) + count
  }
  return out
}

// O que uma sessão concluída soma num período. Sem duração (registrada depois): não entra na média.
export function contribution(session) {
  const duration = typeof session.durationSec === 'number' ? session.durationSec : null
  return {
    sessions: 1,
    volumeKg: round2(session.totals?.volumeKg ?? 0),
    sets: session.totals?.sets ?? 0,
    durationSec: duration ?? 0,
    timed: duration == null ? 0 : 1,
    prs: session.prs?.length ?? 0,
    muscles: muscleSets(session.exercises),
    direct: directSets(session.exercises),
  }
}

// Recordes da sessão com o nome do exercício (a lista dos relatórios não abre a sessão).
export function sessionRecords(session) {
  const names = new Map((session.exercises ?? []).map((exercise) => [exercise.exerciseId, exercise.ex?.name]))
  return (session.prs ?? []).map((record) => {
    const entry = {
      sessionId: session.id,
      date: session.date,
      exerciseId: record.exerciseId,
      name: String(names.get(record.exerciseId) ?? 'Exercício').slice(0, 80),
      kind: record.kind,
      value: record.value,
    }
    if (record.before > 0) entry.before = record.before
    if (record.weightKg > 0) entry.weightKg = record.weightKg
    return entry
  })
}

// ---------- períodos ----------

// Mapa de músculos somado (sign 1) ou tirado (sign -1); músculo zerado sai do mapa.
function addMuscles(map, part, sign) {
  const out = { ...(map ?? {}) }
  for (const [muscle, value] of Object.entries(part ?? {})) {
    const next = round2((out[muscle] ?? 0) + sign * value)
    if (next > 0) out[muscle] = next
    else delete out[muscle]
  }
  return out
}

// Soma (sign 1) ou tira (sign -1) uma contribuição. Nada fica negativo.
function addBucket(bucket, part, sign = 1) {
  const base = { ...emptyBucket(), ...(bucket ?? {}) }
  const sum = (key) => Math.max(0, base[key] + sign * part[key])
  return {
    sessions: sum('sessions'),
    volumeKg: Math.max(0, round2(base.volumeKg + sign * part.volumeKg)),
    sets: sum('sets'),
    durationSec: sum('durationSec'),
    timed: Math.min(sum('timed'), sum('sessions')),
    prs: sum('prs'),
    muscles: addMuscles(base.muscles, part.muscles, sign),
    direct: addMuscles(base.direct, part.direct, sign),
  }
}

function mapDifference(after, before) {
  const out = {}
  for (const muscle of new Set([...Object.keys(after), ...Object.keys(before)])) {
    const diff = round2((after[muscle] ?? 0) - (before[muscle] ?? 0))
    if (diff) out[muscle] = diff
  }
  return out
}

// Diferença entre duas contribuições (editar uma sessão): o que muda, para somar de uma vez.
function difference(after, before) {
  const out = { muscles: mapDifference(after.muscles, before.muscles), direct: mapDifference(after.direct, before.direct) }
  for (const key of ['sessions', 'volumeKg', 'sets', 'durationSec', 'timed', 'prs']) out[key] = after[key] - before[key]
  return out
}

function updateMap(map, key, change) {
  if (!map[key]) return map
  const next = change(map[key])
  const out = { ...map }
  if (next.sessions > 0) out[key] = next
  else delete out[key]
  return out
}

// Mais novo primeiro; no mesmo dia, pela sessão (ordem fixa: o incremental e o recálculo chegam na mesma
// lista); dentro da sessão, a ordem dos recordes dela (sort estável).
function sortRecords(records) {
  const order = (a, b) => (a < b ? 1 : a > b ? -1 : 0)
  return [...records].sort((a, b) => order(a.date, b.date) || order(a.sessionId, b.sessionId))
}

function pick(map, keys) {
  return Object.fromEntries(keys.map((key) => [key, map[key]]))
}

// Tetos: 53 semanas, 12 meses (os mais recentes), dias dos 12 meses mais recentes com treino, 30 recordes.
function capReports(reports) {
  const recent = (map, max) => Object.keys(map).sort().slice(-max)
  const months = new Set([...new Set(Object.keys(reports.days).map(monthKey))].sort().slice(-MONTHS_MAX))
  return {
    weeks: pick(reports.weeks, recent(reports.weeks, WEEKS_MAX)),
    months: pick(reports.months, recent(reports.months, MONTHS_MAX)),
    total: reports.total,
    days: Object.fromEntries(Object.entries(reports.days).filter(([date]) => months.has(monthKey(date)))),
    records: sortRecords(reports.records).slice(0, RECORDS_MAX),
  }
}

function listed(reports, session) {
  return (reports.days[session.date] ?? []).some((entry) => entry.id === session.id)
}

// Sessão contada que já saiu da lista dos dias (mais antiga que os 12 meses guardados). Só existe se o total
// conta mais sessões do que a lista tem: sem isso, uma sessão de fora da lista nunca entrou (ex.: de antes dos
// relatórios existirem, ainda sem o recálculo) e editar ou excluir não mexe nos relatórios.
function countedOutsideWindow(reports, date) {
  const listed = Object.values(reports.days).reduce((sum, entries) => sum + entries.length, 0)
  const months = Object.keys(reports.days).map(monthKey).sort()
  return reports.total.sessions > listed && months.length > 0 && monthKey(date) < months[0]
}

// ---------- concluir, editar, excluir ----------

// Soma uma sessão concluída. Já contada (mesmo id no dia): fica como está, aplicar de novo não duplica.
export function applyToReports(prev, session) {
  const base = normalizeReports(prev)
  if (listed(base, session)) return base
  const part = contribution(session)
  const week = isoWeekKey(session.date)
  const month = monthKey(session.date)
  return capReports({
    weeks: { ...base.weeks, [week]: addBucket(base.weeks[week], part) },
    months: { ...base.months, [month]: addBucket(base.months[month], part) },
    total: addBucket(base.total, part),
    days: { ...base.days, [session.date]: [...(base.days[session.date] ?? []), { id: session.id, name: String(session.dayName ?? 'Treino').slice(0, 80) }] },
    records: [...sessionRecords(session), ...base.records],
  })
}

// Sessão concluída editada (séries, duração; data e dia não mudam): soma a diferença. Sessão que nunca
// entrou nos relatórios (de antes deles existirem, ainda sem recálculo) fica de fora como estava.
export function editReports(prev, before, after) {
  const base = normalizeReports(prev)
  if (!listed(base, before) && !countedOutsideWindow(base, before.date)) return base
  const diff = difference(contribution(after), contribution(before))
  const change = (bucket) => addBucket(bucket, diff)
  const week = isoWeekKey(before.date)
  const month = monthKey(before.date)
  return capReports({
    weeks: updateMap(base.weeks, week, change),
    months: updateMap(base.months, month, change),
    total: change(base.total),
    days: base.days,
    records: [...sessionRecords({ ...after, id: before.id, date: before.date }), ...base.records.filter((record) => record.sessionId !== before.id)],
  })
}

// Excluir: tira a sessão dos períodos, do dia e dos recordes. Nunca contada (dentro da janela e fora do
// dia): nada muda. Mais antiga que a janela: sai do total (e do período, se ele ainda existir).
export function removeFromReports(prev, session) {
  if (!prev) return null
  const base = normalizeReports(prev)
  if (!listed(base, session) && !countedOutsideWindow(base, session.date)) return base
  const part = contribution(session)
  const change = (bucket) => addBucket(bucket, part, -1)
  const days = { ...base.days }
  const left = (days[session.date] ?? []).filter((entry) => entry.id !== session.id)
  if (left.length) days[session.date] = left
  else delete days[session.date]
  return capReports({
    weeks: updateMap(base.weeks, isoWeekKey(session.date), change),
    months: updateMap(base.months, monthKey(session.date), change),
    total: change(base.total),
    days,
    records: base.records.filter((record) => record.sessionId !== session.id),
  })
}

const chronological = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.startedAt ?? 0) - (b.startedAt ?? 0))

// Do zero, a partir das sessões concluídas (recálculo): a mesma soma, em ordem cronológica.
export function buildReports(sessions) {
  let reports = emptyReports()
  for (const session of [...sessions].filter((item) => item.status === 'done').sort(chronological)) {
    reports = applyToReports(reports, session)
  }
  return reports
}

// Os relatórios contam todas as sessões que o resumo do treino conhece? (antes do recálculo, não)
export function coverage(reports, trainingStats) {
  const total = trainingStats?.totalSessions ?? 0
  const counted = reports?.total?.sessions ?? 0
  return { counted, total, complete: counted >= total }
}

// ---------- leitura (telas) ----------

export const PERIODS = [
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mês' },
  { id: 'geral', label: 'Geral' },
]

export function isPeriod(value) {
  return PERIODS.some((period) => period.id === value)
}

// Semana ISO de hoje (segunda a domingo), mês de hoje ou tudo.
export function periodOf(id, today) {
  if (id === 'semana') {
    const from = weekStart(today)
    return { id, from, to: addDays(from, 6), week: isoWeekKey(today) }
  }
  if (id === 'mes') {
    const month = monthKey(today)
    return { id, from: `${month}-01`, to: lastDayOfMonth(month), month }
  }
  return { id: 'geral', from: null, to: null }
}

// "12 a 18 de out", "28 de set a 4 de out", "Outubro de 2026", "Desde 8 de jul".
export function periodLabel(period, firstDate = null) {
  if (period.id === 'semana') {
    const sameMonth = monthKey(period.from) === monthKey(period.to)
    return `${sameMonth ? Number(period.from.slice(8, 10)) : formatDayMonth(period.from)} a ${formatDayMonth(period.to)}`
  }
  if (period.id === 'mes') return formatMonth(period.month)
  return firstDate ? `Desde ${formatDayMonth(firstDate)}` : 'Tudo o que foi registrado'
}

// Para frases: "nesta semana", "neste mês", "até agora".
export function periodPhrase(period) {
  return { semana: 'nesta semana', mes: 'neste mês' }[period.id] ?? 'até agora'
}

export function previousPeriod(period) {
  if (period.id === 'semana') return periodOf('semana', addDays(period.from, -7))
  if (period.id === 'mes') return periodOf('mes', `${shiftMonth(period.month, -1)}-01`)
  return null
}

export function inPeriod(date, period) {
  return !period?.from || (date >= period.from && date <= period.to)
}

export function bucketOf(reports, period) {
  if (!period) return emptyBucket()
  const found = period.id === 'semana' ? reports?.weeks?.[period.week] : period.id === 'mes' ? reports?.months?.[period.month] : reports?.total
  return { ...emptyBucket(), ...(found ?? {}) }
}

export function averageDuration(bucket) {
  return bucket.timed > 0 ? Math.round(bucket.durationSec / bucket.timed) : null
}

export function recordsOf(reports, period) {
  return (reports?.records ?? []).filter((record) => inPeriod(record.date, period))
}

// Barras por semana ISO, da primeira semana guardada até a de hoje (semana sem treino entra com zero; antes
// de começar não há barra). Semana e Mês: no máximo as últimas 12; Geral: até 53.
export function weeklySeries(reports, period, today, metric = 'volumeKg') {
  const current = weekStart(today)
  const first = [...Object.keys(reports?.days ?? {}), ...Object.keys(reports?.weeks ?? {}).map(weekKeyStart)].filter(Boolean).sort()[0]
  const since = first ? Math.floor(daysBetween(weekStart(first), current) / 7) + 1 : 1
  const count = Math.max(1, Math.min(since, period.id === 'geral' ? WEEKS_MAX : 12))
  return Array.from({ length: count }, (_, index) => {
    const start = addDays(current, -7 * (count - 1 - index))
    const key = isoWeekKey(start)
    const bucket = reports?.weeks?.[key]
    const end = addDays(start, 6)
    const highlight = period.id === 'geral' || (period.from <= end && period.to >= start)
    return { key, start, value: bucket?.[metric] ?? 0, sessions: bucket?.sessions ?? 0, highlight, current: start === current }
  })
}

// Segunda-feira da semana ISO 'YYYY-Www' (a semana 1 tem o 4 de janeiro).
function weekKeyStart(key) {
  const match = /^(\d{4})-W(\d{2})$/.exec(key)
  if (!match) return null
  return addDays(weekStart(`${match[1]}-01-04`), (Number(match[2]) - 1) * 7)
}

// Músculos do período, do mais trabalhado ao menos, com a fatia de cada um no total de séries.
export function muscleRanking(bucket) {
  const entries = Object.entries(bucket?.muscles ?? {}).filter(([muscle, sets]) => KNOWN.has(muscle) && sets > 0)
  const total = entries.reduce((sum, [, sets]) => sum + sets, 0)
  return entries
    .map(([muscle, sets]) => ({ muscle, sets, share: total ? sets / total : 0 }))
    .sort((a, b) => b.sets - a.sets || MUSCLES.indexOf(a.muscle) - MUSCLES.indexOf(b.muscle))
}

// Intensidade no mapa (1 a 4) pela proporção do músculo mais trabalhado do período.
export function heatLevels(bucket) {
  const ranking = muscleRanking(bucket)
  const max = ranking[0]?.sets ?? 0
  const levels = {}
  for (const { muscle, sets } of ranking) {
    const ratio = sets / max
    levels[muscle] = ratio >= 0.75 ? 4 : ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1
  }
  return levels
}

// Músculos-alvo do programa (principais dos exercícios), na ordem do mapa.
export function programMuscles(program) {
  const found = new Set()
  for (const day of program?.days ?? []) {
    for (const item of day.items ?? []) for (const muscle of item.ex?.primary ?? []) if (KNOWN.has(muscle)) found.add(muscle)
  }
  return MUSCLES.filter((muscle) => found.has(muscle))
}

// Músculo esquecido: alvo do programa sem nenhuma série direta no período (como secundário de outro
// exercício não conta). Período vazio: nada (a tela já diz que não houve treino).
export function forgottenMuscles(bucket, program) {
  if (!(bucket?.sessions > 0)) return []
  return programMuscles(program).filter((muscle) => !(bucket.direct?.[muscle] > 0))
}

// Nome curto do treino para a célula do calendário: "Treino A" → "A", "Pull 1 — Principal (...)" → "Pull 1".
export function shortDayName(name) {
  const text = String(name ?? '').trim().replace(/\s+/g, ' ')
  const letter = text.match(/^treino\s+(\S{1,3})$/i)
  if (letter) return letter[1]
  const head = text.split(/\s+[—–-]\s+|\s*\(|:\s/)[0].trim()
  return head || text
}

// Mês em semanas de segunda a domingo (5 ou 6 linhas), com os treinos de cada dia.
export function calendarWeeks(reports, month, today) {
  const first = `${month}-01`
  const last = lastDayOfMonth(month)
  const start = weekStart(first)
  const rows = Math.floor(daysBetween(start, weekStart(last)) / 7) + 1
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: 7 }, (_, column) => {
      const date = addDays(start, row * 7 + column)
      return {
        date,
        day: Number(date.slice(8, 10)),
        inMonth: monthKey(date) === month,
        today: date === today,
        future: date > today,
        sessions: reports?.days?.[date] ?? [],
      }
    }),
  )
}

// Meses que o calendário mostra: do primeiro com treino guardado até o de hoje (no máximo 12). Treino num
// mês depois do de hoje (fuso ou relógio de quem vê diferente de quem treinou) estica até ele: nunca vazio.
export function calendarMonths(reports, today) {
  const dates = Object.keys(reports?.days ?? {}).sort()
  const current = monthKey(today)
  const last = dates.length && monthKey(dates.at(-1)) > current ? monthKey(dates.at(-1)) : current
  const oldest = shiftMonth(last, -(MONTHS_MAX - 1))
  const first = dates.length ? monthKey(dates[0]) : current
  const start = first < oldest ? oldest : first > current ? current : first
  const months = []
  for (let month = start; month <= last; month = shiftMonth(month, 1)) months.push(month)
  return months
}
