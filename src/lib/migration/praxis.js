// Migração dos dados do João da Praxis para o Jota Fit (fase 6), sem Firebase: testada em praxis.test.js e
// usada por scripts/migrate-praxis.mjs. O export da SQLite da Praxis vira os documentos do app com as mesmas
// funções que o app usa ao salvar o programa, concluir a sessão (recordes, exerciseStats, stats/training),
// lançar comida (porção, totais do dia), salvar refeição, metas, peso e, desde a fase 10, o regime
// (suplementos e remédios, as marcações por dia e stats/supplements): o dado migrado fica igual ao do app.
// Ids determinísticos `praxis_<id na Praxis>` (rodar de novo regrava os mesmos documentos). Horários em ms
// aqui; datas de documento vão como Date (o Admin SDK grava como Timestamp).
import { buildCatalog, equipmentFor, groupFor, musclesFor, stepsFor } from '../catalog/build.js'
import { focusFor, viewFor } from '../catalog/muscles.js'
import { normalize } from '../catalog/text.js'
import { buildOwnExercise } from '../exercise-model.js'
import { buildItem, buildMeal, mealProblem, sanitizeItem as sanitizeFoodItem, withItems } from '../food/day.js'
import { buildOwnFood, ownFoodProblem } from '../food/foods.js'
import { MACROS, perOf, round1 } from '../food/quantity.js'
import { buildProfile, profileProblem } from '../food/targets.js'
import { goalOf } from '../food/totals.js'
import { applyWeight, cleanWeight, NOTE_MAX as WEIGHT_NOTE_MAX } from '../food/weight.js'
import { LIMITS, cleanText, defaultsFor, sanitizeItem as sanitizeProgramItem, sanitizeProgram, snapshotOf } from '../program/model.js'
import { isDateKey, localDateKey } from '../training/dates.js'
import { fieldsFor, targetOf } from '../training/prefill.js'
import { assistFromPraxis } from '../training/assist.js'
import { SESSION_LIMITS, exerciseSnapshot, exercisesById, finishSession, sanitizeExercises } from '../training/session.js'
import { applyToExerciseStats, applyToTrainingStats, emptyTrainingStats, previousForDay } from '../training/stats.js'
import { buildNutritionStats } from '../reports/nutrition.js'
import { buildReports } from '../reports/training.js'
import { buildSupplementStats } from '../supplements/history.js'
import { LIMITS as SUPPLEMENT_LIMITS, buildSupplement, sanitizeMark, sanitizeSupplement, supplementForm, takenOf } from '../supplements/model.js'

export const PREFIX = 'praxis_'
// O João treina e come em Fortaleza: a data de cada registro é a local (UTC-3, sem horário de verão).
export const TIME_ZONE = 'America/Fortaleza'
// Treino livre (e sessão sem programa): programa e dia sintéticos, válidos para as regras.
export const FREE_ID = `${PREFIX}livre`
export const FREE_NAME = 'Treino livre'
// Coleções com documentos `praxis_*` (as regras reservam o prefixo para esta migração).
export const OWN_COLLECTIONS = ['programs', 'sessions', 'exercises', 'foods', 'meals', 'supplements']

export const praxisId = (id) => `${PREFIX}${id}`
export const isPraxisId = (id) => typeof id === 'string' && id.startsWith(PREFIX)

const byPosition = (a, b) => (a.position ?? 0) - (b.position ?? 0)

function groupBy(rows, key) {
  const map = new Map()
  for (const row of rows ?? []) {
    if (!map.has(row[key])) map.set(row[key], [])
    map.get(row[key]).push(row)
  }
  return map
}

function countBy(list, key) {
  const counts = {}
  for (const item of list) counts[item[key]] = (counts[item[key]] ?? 0) + 1
  return counts
}

// "2026-07-11 01:58:27" (SQLite, UTC) ou ISO "2026-07-11T01:57:12.109Z" -> ms.
export function parseTime(value) {
  if (value == null || value === '') return null
  const text = String(value).trim()
  const sqlite = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text)
  const ms = Date.parse(sqlite ? `${text.replace(' ', 'T')}Z` : text)
  return Number.isFinite(ms) ? ms : null
}

export function localDate(ms) {
  return localDateKey(ms, TIME_ZONE)
}

// Texto acima do limite do app: corta na última palavra inteira e marca com "…".
export function clip(value, max) {
  const text = cleanText(value)
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  const head = space > max * 0.6 ? cut.slice(0, space) : cut
  return `${head.replace(/[\s,;:.·–—-]+$/, '')}…`
}

const toDate = (ms, fallback) => new Date(ms ?? fallback)

// ---------- exercícios ----------

// Exercício que não está no catálogo vira exercício próprio (mesma forma que o app cria), com os músculos
// que a Praxis diz quando diz.
export function ownExerciseFrom(row) {
  const muscles = musclesFor(row)
  const tracking = ['reps', 'weight_reps', 'duration', 'distance'].includes(row.tracking_type) ? row.tracking_type : 'reps'
  const group = groupFor(row, muscles.primary) ?? 'Calistenia e skills'
  const own = buildOwnExercise({ name: row.name_pt || row.name, group, equipment: equipmentFor(row), tracking, steps: stepsFor(row).steps.join('\n') })
  if (!muscles.primary.length) return own
  const primary = muscles.primary.slice(0, 6)
  const secondary = muscles.secondary.slice(0, 10)
  return { ...own, primary, secondary, view: viewFor(primary, secondary), focus: focusFor(primary, secondary) }
}

// Linha de workout_exercises -> item do catálogo do Jota Fit. O catálogo saiu deste mesmo export na fase 2
// (build-catalog.mjs): refazer o build dá o id de cada linha, conferido contra o catálogo publicado.
export function createExerciseResolver(rows, catalogItems, curated = []) {
  const { items, idByRow } = buildCatalog(rows, curated)
  const published = new Map(catalogItems.map((item) => [item.id, item]))
  const rebuilt = new Map(items.map((item) => [item.id, item]))
  const rowsById = new Map(rows.map((row) => [row.id, row]))
  const own = new Map()
  const cache = new Map()
  const catalogMatches = items.length === catalogItems.length && items.every((item, index) => item.id === catalogItems[index].id && item.name === catalogItems[index].name)

  function resolve(rowId) {
    if (cache.has(rowId)) return cache.get(rowId)
    const row = rowsById.get(rowId)
    const catalogId = idByRow[rowId]
    const item = catalogId ? published.get(catalogId) : null
    let result = null
    if (item && item.name === rebuilt.get(catalogId)?.name) result = { id: item.id, exercise: item, own: false }
    else if (row) {
      const id = praxisId(row.id)
      const exercise = { id, ...ownExerciseFrom(row) }
      own.set(id, { exercise, row })
      result = { id, exercise, own: true }
    }
    cache.set(rowId, result)
    return result
  }

  return { resolve, own, catalogMatches }
}

// ---------- programa ----------

const PURPOSE_LABELS = { skill: 'Skill', strength: 'Força', hypertrophy: 'Hipertrofia', preparation: 'Preparação' }

// Meta do item (ou do exercício na sessão): o que a Praxis tinha; o que faltar, o padrão do app para o tipo
// de registro (o mesmo que ele usa ao pôr o exercício no dia).
function prescription(row, ex) {
  const defaults = defaultsFor(ex)
  return {
    sets: row.target_sets ?? defaults.sets,
    restSec: row.rest_seconds ?? defaults.restSec,
    repMin: row.rep_min ?? row.rep_max ?? defaults.repMin,
    repMax: row.rep_max ?? row.rep_min ?? defaults.repMax,
    durationSec: row.target_duration_seconds ?? defaults.durationSec,
    distanceM: defaults.distanceM,
  }
}

const groupIdOf = (row) => (row.superset_group != null && row.superset_group !== '' ? `g${row.superset_group}` : undefined)

// Programa ativo da Praxis -> programs/praxis_<id> como o editor do app salva (sanitizeProgram).
export function mapProgram(data, { resolve, uid, userName, now }) {
  const programs = data.workout_programs ?? []
  const source = programs.find((program) => Number(program.is_active) === 1)
  if (!source) return { program: null, report: { source: programs.length, days: 0, items: 0, clippedNotes: 0, dayNotes: 0, unresolved: [] } }
  const days = (data.workout_days ?? []).filter((day) => day.program_id === source.id).sort(byPosition)
  const itemsByDay = groupBy(data.workout_day_exercises, 'workout_day_id')
  const unresolved = []
  let clippedNotes = 0
  let sourceItems = 0
  const draft = {
    name: clip(source.name, LIMITS.programName) || 'Programa da Praxis',
    goal: clip(source.description, LIMITS.goal),
    days: days.map((day) => ({
      id: praxisId(day.id),
      name: clip(day.name, LIMITS.dayName) || 'Treino',
      focus: '',
      items: (itemsByDay.get(day.id) ?? []).sort(byPosition).flatMap((row) => {
        sourceItems += 1
        const ref = resolve(row.exercise_id)
        if (!ref) {
          unresolved.push(row.exercise_id)
          return []
        }
        const ex = snapshotOf(ref.exercise)
        if (cleanText(row.notes).length > LIMITS.note) clippedNotes += 1
        const note = clip(row.notes, LIMITS.note) || PURPOSE_LABELS[row.purpose] || ''
        return [{ id: praxisId(row.id), exerciseId: ref.id, ex, ...prescription(row, ex), groupId: groupIdOf(row), note }]
      }),
    })),
  }
  const clean = sanitizeProgram(draft)
  return {
    program: {
      id: praxisId(source.id),
      doc: {
        name: clean.name,
        goal: clean.goal,
        active: true,
        createdBy: uid,
        createdByName: userName,
        days: clean.days,
        videoUrls: [],
        createdAt: toDate(parseTime(source.created_at), now),
      },
    },
    report: {
      source: programs.length,
      name: clean.name,
      sourceDays: days.length,
      days: clean.days.length,
      sourceItems,
      items: clean.days.reduce((sum, day) => sum + day.items.length, 0),
      clippedNotes,
      dayNotes: days.filter((day) => cleanText(day.notes)).length,
      unresolved,
    },
  }
}

// ---------- sessões ----------

// Séries lançadas de uma vez (menos de 20 s entre uma e outra, ou sessão de uma série fechada em menos de
// 2 min): registro depois do treino, sem duração real. Aberta mais de 4 h: ficou aberta depois do treino e
// a duração vai até a última série.
const BATCH_GAP_SEC = 20
const SINGLE_SET_MAX_SEC = 120
const LEFT_OPEN_SEC = 4 * 3600

export function sessionTiming(row, setTimes = []) {
  const startedAt = parseTime(row.started_at)
  const completedAt = parseTime(row.completed_at) ?? startedAt
  const recorded = Number.isFinite(row.duration_seconds) ? row.duration_seconds : Math.round((completedAt - startedAt) / 1000)
  const times = setTimes.filter(Number.isFinite).sort((a, b) => a - b)
  const batch = times.length > 1 ? (times.at(-1) - times[0]) / 1000 / (times.length - 1) < BATCH_GAP_SEC : recorded < SINGLE_SET_MAX_SEC
  if (batch) return { startedAt, finishedAt: completedAt, durationSec: null, retro: true, kind: 'lancada' }
  if (recorded > LEFT_OPEN_SEC && times.length) {
    const last = times.at(-1)
    return { startedAt, finishedAt: last, durationSec: Math.max(0, Math.round((last - startedAt) / 1000)), retro: false, kind: 'aberta' }
  }
  return { startedAt, finishedAt: completedAt, durationSec: Math.max(0, recorded), retro: false, kind: 'normal' }
}

// set_role da Praxis (warmup | work) -> tipo de série do app. RIR 0 é "até a falha".
export function setType(row) {
  const role = String(row.set_role ?? 'work').toLowerCase()
  if (['warmup', 'drop', 'failure'].includes(role)) return role
  return row.rir === 0 ? 'failure' : 'work'
}

const SKIP_LABELS = { abandoned: 'abandonada', active: 'em andamento' }

function skipReason(row, includeSmoke) {
  if (row.status !== 'completed') return SKIP_LABELS[row.status] ?? `status ${row.status}`
  // Teste da A.N.A. (como o catálogo da fase 2 já fazia com os exercícios "smoke").
  if (!includeSmoke && /smoke/i.test(`${row.program_name_snapshot ?? ''} ${row.workout_day_name_snapshot ?? ''}`)) return 'teste (smoke)'
  return null
}

const SET_FIELDS = { weight_kg: 'weightKg', reps: 'reps', duration_seconds: 'durationSec', distance_m: 'distanceM' }

// Sessões concluídas -> rascunho da sessão do app (status ativo, séries marcadas). Os recordes, os totais e
// os músculos vêm de finishSession, em ordem cronológica (rebuildTraining).
export function mapSessions(data, { resolve, includeSmoke = false }) {
  const exercisesBySession = groupBy(data.workout_session_exercises, 'session_id')
  const setsByExercise = groupBy(data.workout_session_sets, 'session_exercise_id')
  const drafts = []
  const skipped = []
  const report = { sourceExercises: 0, exercises: 0, skippedExercises: 0, unresolved: 0, sourceSets: 0, sets: 0, failure: 0, droppedValues: [], timing: {}, kindById: {}, clippedNotes: 0, setNotes: 0, bands: 0 }

  for (const row of data.workout_sessions ?? []) {
    const exerciseRows = [...(exercisesBySession.get(row.id) ?? [])].sort(byPosition)
    const setCount = exerciseRows.reduce((sum, exercise) => sum + (setsByExercise.get(exercise.id)?.length ?? 0), 0)
    report.sourceExercises += exerciseRows.length
    report.sourceSets += setCount
    const reason = skipReason(row, includeSmoke)
    const startedAt = parseTime(row.started_at)
    if (reason) {
      skipped.push({ id: row.id, reason, date: startedAt != null ? localDate(startedAt) : null, dayName: row.workout_day_name_snapshot || FREE_NAME, sets: setCount })
      continue
    }
    const timing = sessionTiming(row, exerciseRows.flatMap((exercise) => (setsByExercise.get(exercise.id) ?? []).map((set) => parseTime(set.completed_at))))
    report.timing[timing.kind] = (report.timing[timing.kind] ?? 0) + 1
    report.kindById[praxisId(row.id)] = timing.kind
    const itemIds = new Set()
    const exercises = exerciseRows.flatMap((exerciseRow) => {
      const ref = resolve(exerciseRow.exercise_id)
      if (!ref) {
        report.unresolved += 1
        return []
      }
      const ex = exerciseSnapshot(snapshotOf(ref.exercise))
      const fields = fieldsFor(ex.tracking)
      let itemId = praxisId(exerciseRow.workout_day_exercise_id ?? exerciseRow.id)
      if (itemIds.has(itemId)) itemId = praxisId(exerciseRow.id)
      itemIds.add(itemId)
      const sets = [...(setsByExercise.get(exerciseRow.id) ?? [])]
        .sort((a, b) => (a.set_number ?? 0) - (b.set_number ?? 0))
        .map((set) => {
          const type = setType(set)
          if (type === 'failure' && set.set_role !== 'failure') report.failure += 1
          if (cleanText(set.notes)) report.setNotes += 1
          if (set.band_level && set.band_level !== 'none') report.bands += 1
          const out = { type, done: true, doneAt: parseTime(set.completed_at) ?? timing.startedAt }
          const assist = assistFromPraxis(set.band_level)
          if (assist) out.assist = assist
          for (const [column, field] of Object.entries(SET_FIELDS)) {
            if (set[column] == null) continue
            if (fields.includes(field)) out[field] = set[column]
            else report.droppedValues.push(`${ex.name}: ${field} ${set[column]}`)
          }
          return out
        })
      const target = targetOf(sanitizeProgramItem({ id: itemId, exerciseId: ref.id, ex, ...prescription(exerciseRow, ex) }))
      const exercise = { itemId, exerciseId: ref.id, ex, target, sets }
      const groupId = groupIdOf(exerciseRow)
      if (groupId) exercise.groupId = groupId
      if (!sets.length) {
        exercise.skipped = true
        report.skippedExercises += 1
      }
      report.exercises += 1
      report.sets += sets.length
      return [exercise]
    })
    if (cleanText(row.notes).length > SESSION_LIMITS.note) report.clippedNotes += 1
    const free = !row.workout_day_id
    drafts.push({
      id: praxisId(row.id),
      programId: free || !row.workout_program_id ? FREE_ID : praxisId(row.workout_program_id),
      programName: clip(row.program_name_snapshot, LIMITS.programName) || FREE_NAME,
      dayId: free ? FREE_ID : praxisId(row.workout_day_id),
      dayName: clip(row.workout_day_name_snapshot, LIMITS.programName) || FREE_NAME,
      status: 'active',
      startedAt: timing.startedAt,
      finishedAt: timing.finishedAt,
      durationSec: timing.durationSec,
      date: localDate(timing.startedAt),
      retro: timing.retro,
      note: clip(row.notes, SESSION_LIMITS.note),
      exercises: exercises.slice(0, SESSION_LIMITS.exercises),
      totals: { volumeKg: 0, sets: 0, reps: 0, durationSec: 0 },
      prs: [],
      muscles: [],
    })
  }
  return { drafts, skipped, report }
}

const chronological = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.startedAt ?? 0) - (b.startedAt ?? 0))

// Todas as sessões concluídas em ordem, como se o app concluísse uma a uma: recordes contra o melhor de antes,
// comparação com a última do mesmo dia, exerciseStats e stats/training. As do app (`existing`) entram como
// estão gravadas; as da Praxis (`drafts`) passam por finishSession. `programDays`: { programId: dias }, para
// os ciclos do programa (o mesmo que o app e o rebuild-stats gravam).
export function rebuildTraining({ existing = [], drafts = [], today, programDays = {} }) {
  const pending = new Set(drafts.map((draft) => draft.id))
  const exerciseStats = {}
  let training = null
  const sessions = []
  for (const session of [...existing, ...drafts].sort(chronological)) {
    let done = session
    if (pending.has(session.id)) {
      const ids = [...exercisesById(session).keys()]
      const bestById = Object.fromEntries(ids.map((id) => [id, exerciseStats[id]?.best ?? null]))
      // Treino livre não tem "o mesmo dia" para comparar.
      const previous = session.dayId === FREE_ID ? null : previousForDay(training, session)
      done = { ...finishSession(session, { now: session.finishedAt, durationSec: session.durationSec, note: session.note, bestById, previous }), id: session.id }
      sessions.push(done)
    }
    for (const [id, group] of exercisesById(done)) {
      const next = applyToExerciseStats(exerciseStats[id], { sessionId: done.id, date: done.date, name: group.name, sets: group.sets, tracking: group.tracking })
      if (next) exerciseStats[id] = next
    }
    training = applyToTrainingStats(training, done, today, { programDays: programDays[done.programId] })
  }
  return { sessions, exerciseStats, training: training ?? emptyTrainingStats(today) }
}

// Sessão concluída como o app grava (store.js: sessionDoc + finishedFields).
export function sessionDoc(session) {
  return {
    programId: session.programId,
    programName: session.programName,
    dayId: session.dayId,
    dayName: session.dayName,
    status: 'done',
    startedAt: new Date(session.startedAt),
    finishedAt: new Date(session.finishedAt ?? session.startedAt),
    durationSec: session.durationSec ?? null,
    date: session.date,
    retro: Boolean(session.retro),
    note: session.note || null,
    exercises: sanitizeExercises(session.exercises),
    totals: session.totals,
    prs: session.prs ?? [],
    muscles: session.muscles ?? [],
    previous: session.previous ?? null,
    createdAt: new Date(session.startedAt),
  }
}

// ---------- alimentação ----------

// Refeição da Praxis -> refeição do app. Os dois lanches viram "Lanche" (o app não separa manhã e tarde).
export const SLOT_BY_PRAXIS = {
  breakfast: 'cafe',
  snack_morning: 'lanche',
  lunch: 'almoco',
  snack_afternoon: 'lanche',
  dinner: 'jantar',
  snack: 'lanche',
  other: 'extra',
}

const FOOD_MATCH = [
  ['name', 'name'],
  ['serving_label', 'servingLabel'],
  ['serving_grams', 'servingGrams'],
  ['kcal', 'kcal'],
  ['protein_g', 'proteinG'],
  ['carbs_g', 'carbsG'],
  ['fat_g', 'fatG'],
  ['fiber_g', 'fiberG'],
]

// Porção acima de 40 caracteres (limite do app): sai o comentário entre parênteses; se ainda passar, corta.
export function servingLabelOf(label) {
  const text = cleanText(label) || '1 porção'
  if (text.length <= 40) return text
  return clip(text.replace(/\s*\([^)]*\)/g, '').trim() || text, 40)
}

// food_items ativos: o do catálogo BR da Praxis (seed_*) que o Jota Fit já tem igual fica ligado ao catálogo
// (o app só cria documento para item do catálogo quando é favorito); os outros viram foods/praxis_<id>.
export function mapFoods(data, { foodCatalog, now }) {
  const catalog = new Map(foodCatalog.map((item) => [item.id, item]))
  const refs = new Map()
  const foods = []
  const linked = []
  const catalogFavorites = []
  const skipped = []
  for (const row of data.food_items ?? []) {
    if (row.status && row.status !== 'active') {
      skipped.push({ id: row.id, name: row.name, reason: row.status })
      continue
    }
    const item = row.source === 'seed' ? catalog.get(row.id) : null
    if (item && FOOD_MATCH.every(([column, key]) => (row[column] ?? 0) === (item[key] ?? 0))) {
      refs.set(row.id, { food: item, source: 'catalogo' })
      linked.push(row.id)
      if (Number(row.is_favorite) === 1) catalogFavorites.push(item.name)
      continue
    }
    const form = {
      name: row.name,
      brand: row.brand,
      servingLabel: servingLabelOf(row.serving_label),
      servingGrams: row.serving_grams,
      kcal: row.kcal,
      proteinG: row.protein_g,
      carbsG: row.carbs_g,
      fatG: row.fat_g,
      fiberG: row.fiber_g,
      barcode: row.barcode,
      favorite: Number(row.is_favorite) === 1,
      source: row.source === 'openfoodfacts' ? 'off' : 'proprio',
    }
    const problem = ownFoodProblem(form)
    if (problem) {
      skipped.push({ id: row.id, name: row.name, reason: problem })
      continue
    }
    const id = praxisId(row.id)
    const doc = buildOwnFood(form)
    foods.push({ id, doc: { ...doc, createdAt: toDate(parseTime(row.created_at), now) } })
    refs.set(row.id, { food: { id, ...doc }, source: doc.source })
  }
  return { refs, foods, report: { source: (data.food_items ?? []).length, own: foods.length, linked: linked.length, catalogFavorites, skipped, withBarcode: foods.filter((food) => food.doc.barcode).length } }
}

// Nome do registro: a Praxis mostra "Nome (Marca)"; no app nome e marca ficam separados.
function nameOf(log, food) {
  const snapshot = cleanText(log.name_snapshot)
  const brand = cleanText(food?.brand) || null
  if (!food) return { name: snapshot || 'Alimento', brand: null }
  if (!snapshot || snapshot === food.name || (brand && snapshot === `${food.name} (${brand})`)) return { name: food.name, brand }
  return { name: snapshot, brand: null }
}

// Sem o alimento na Praxis: a base por porção sai do próprio registro.
function foodFromLog(log) {
  const servings = log.servings > 0 ? log.servings : 1
  return {
    id: null,
    name: cleanText(log.name_snapshot) || 'Alimento',
    servingLabel: '1 porção',
    servingGrams: log.grams > 0 ? log.grams / servings : null,
    kcal: (log.kcal ?? 0) / servings,
    proteinG: (log.protein_g ?? 0) / servings,
    carbsG: (log.carbs_g ?? 0) / servings,
    fatG: (log.fat_g ?? 0) / servings,
    fiberG: (log.fiber_g ?? 0) / servings,
  }
}

const recordedMacros = (log) => ({
  kcal: Math.round(log.kcal ?? 0),
  proteinG: round1(log.protein_g ?? 0),
  carbsG: round1(log.carbs_g ?? 0),
  fatG: round1(log.fat_g ?? 0),
  fiberG: round1(log.fiber_g ?? 0),
})

// Um registro -> item do dia, como o app lança (buildItem). Com gramas e porção em gramas, vale o peso
// (a Praxis às vezes guardou a porção errada e o peso certo). Os macros são os registrados na Praxis.
export function logItem(log, { refs, createdAt }) {
  const ref = refs.get(log.food_item_id)
  const food = ref?.food ?? foodFromLog(log)
  const per = perOf(food)
  const { name, brand } = nameOf(log, ref?.food)
  const slot = SLOT_BY_PRAXIS[log.meal_slot] ?? 'extra'
  const source = log.meal_id ? 'refeicao' : (ref?.source ?? 'proprio')
  const options = { slot, source, now: createdAt, makeId: () => praxisId(log.id) }
  const quantity = log.grams > 0 && per.grams ? { grams: log.grams } : { servings: log.servings > 0 ? log.servings : 1 }
  let item
  let quantityFixed = false
  try {
    item = buildItem({ ...food, name, brand }, quantity, options)
  } catch {
    item = buildItem({ ...food, name, brand }, { servings: 1 }, options)
    quantityFixed = true
  }
  const recorded = recordedMacros(log)
  const differs = MACROS.some((key) => Math.abs(item[key] - recorded[key]) > (key === 'kcal' ? 1 : 0.15))
  if (differs) Object.assign(item, recorded)
  return { item, differs, quantityFixed, servingsFromGrams: 'grams' in quantity && Math.abs(item.qty.servings - log.servings) > 0.01 }
}

// food_logs -> um dia por data (foodDays/<data>), itens na ordem em que foram lançados.
export function mapFoodLogs(data, { refs }) {
  const days = new Map()
  const report = { source: (data.food_logs ?? []).length, items: 0, macrosKept: 0, servingsFromGrams: 0, quantityFixed: 0, notes: 0, missingFood: 0, invalidDate: 0 }
  const logs = (data.food_logs ?? []).map((log, index) => ({ log, index, at: parseTime(log.created_at) ?? 0 }))
  logs.sort((a, b) => a.at - b.at || a.index - b.index)
  const used = new Map()
  for (const { log, at } of logs) {
    // O id do dia é a data: fora do formato, as regras não deixariam o app mexer nele depois.
    if (!isDateKey(log.date)) {
      report.invalidDate += 1
      continue
    }
    // Mesmo segundo: um milissegundo a mais para cada um, na ordem do export (o app ordena por createdAt).
    let createdAt = at
    while (used.get(log.date)?.has(createdAt)) createdAt += 1
    if (!used.has(log.date)) used.set(log.date, new Set())
    used.get(log.date).add(createdAt)
    const result = logItem(log, { refs, createdAt })
    if (!days.has(log.date)) days.set(log.date, [])
    days.get(log.date).push(result.item)
    report.items += 1
    if (result.differs) report.macrosKept += 1
    if (result.servingsFromGrams) report.servingsFromGrams += 1
    if (result.quantityFixed) report.quantityFixed += 1
    if (cleanText(log.note)) report.notes += 1
    if (!refs.has(log.food_item_id)) report.missingFood += 1
  }
  report.days = days.size
  return { days, report }
}

// O dia como fica gravado: itens do app que já estavam (intactos) + os da Praxis; totais = soma dos itens.
export function mergeDay(existing, date, praxisItems) {
  const kept = (existing?.items ?? []).filter((item) => !isPraxisId(item?.id))
  const day = withItems({ date, waterMl: existing?.waterMl ?? 0 }, [...kept, ...praxisItems.map(sanitizeFoodItem)])
  if (existing?.goalSnapshot) day.goalSnapshot = existing.goalSnapshot
  return day
}

const slotFromName = [
  [/\bcafe\b/, 'cafe'],
  [/\balmoco\b/, 'almoco'],
  [/\bjantar\b/, 'jantar'],
  [/\bceia\b/, 'ceia'],
  [/\blanche\b|\bpre treino\b|\bpos treino\b/, 'lanche'],
]

// Refeição padrão da refeição salva: pelo nome ("Almoço cutting"); senão a refeição em que ela mais foi
// lançada; senão Extra (o padrão do app).
export function mealSlotOf(meal, logs = []) {
  const name = normalize(meal.name)
  const byName = slotFromName.find(([pattern]) => pattern.test(name))
  if (byName) return byName[1]
  const counts = {}
  for (const log of logs) if (log.meal_id === meal.id) counts[SLOT_BY_PRAXIS[log.meal_slot] ?? 'extra'] = (counts[SLOT_BY_PRAXIS[log.meal_slot] ?? 'extra'] ?? 0) + 1
  const [top] = Object.entries(counts).sort((a, b) => b[1] - a[1])
  return top?.[0] ?? 'extra'
}

// food_meals ativas + itens -> meals/praxis_<id> como o app salva (buildMeal). Arquivada = apagada na Praxis.
export function mapMeals(data, { refs, now }) {
  const itemsByMeal = groupBy(data.food_meal_items, 'meal_id')
  const meals = []
  const skipped = []
  let notes = 0
  for (const row of data.food_meals ?? []) {
    if (row.status && row.status !== 'active') {
      skipped.push({ id: row.id, name: row.name, reason: row.status === 'archived' ? 'arquivada' : row.status })
      continue
    }
    const slot = mealSlotOf(row, data.food_logs)
    const createdAt = parseTime(row.created_at) ?? now
    const items = [...(itemsByMeal.get(row.id) ?? [])]
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .flatMap((mealItem, index) => {
        const ref = refs.get(mealItem.food_item_id)
        if (!ref) return []
        try {
          return [buildItem(ref.food, { servings: mealItem.servings > 0 ? mealItem.servings : 1 }, { slot, source: ref.source, now: createdAt + index, makeId: () => praxisId(mealItem.id) })]
        } catch {
          return []
        }
      })
    const meal = buildMeal({ name: row.name, slot, items })
    const problem = mealProblem(meal)
    if (problem) {
      skipped.push({ id: row.id, name: row.name, reason: problem })
      continue
    }
    if (cleanText(row.notes)) notes += 1
    meals.push({ id: praxisId(row.id), doc: { ...meal, createdAt: toDate(createdAt, now) } })
  }
  return { meals, report: { source: (data.food_meals ?? []).length, migrated: meals.length, skipped, notes } }
}

const SEX = { male: 'masculino', female: 'feminino' }
const ACTIVITY = { sedentary: 'sedentario', light: 'leve', moderate: 'moderado', active: 'alto', very: 'atleta', very_active: 'atleta' }
const GOAL = { lose: 'perder', maintain: 'manter', gain: 'ganhar' }

// nutrition_profile -> nutrition/profile como a tela Metas salva (buildProfile). A Praxis não tinha meta de
// água nem peso desejado: ficam sem meta (0 e vazio), nada inventado.
export function mapProfile(row, { uid, userName }) {
  if (!row) return { profile: null, problem: null }
  const form = {
    sex: SEX[row.sex] ?? null,
    birthYear: Number.isInteger(row.birth_year) ? row.birth_year : null,
    heightCm: typeof row.height_cm === 'number' ? row.height_cm : null,
    activity: ACTIVITY[row.activity] ?? null,
    goal: GOAL[row.goal] ?? 'manter',
    targetKcal: row.target_kcal,
    targetProteinG: row.target_protein_g ?? 0,
    targetCarbsG: row.target_carbs_g ?? 0,
    targetFatG: row.target_fat_g ?? 0,
    targetFiberG: row.target_fiber_g ?? 0,
    targetWaterMl: 0,
    targetWeightKg: null,
  }
  const problem = profileProblem(form)
  if (problem) return { profile: null, problem }
  return { profile: buildProfile(form, { uid, name: userName }), problem: null }
}

// body_weight_logs -> weights/<data> (um por dia, o último registro do dia vale).
export function mapWeights(data) {
  const byDate = new Map()
  const skipped = []
  const rows = [...(data.body_weight_logs ?? [])].sort((a, b) => (parseTime(a.created_at) ?? 0) - (parseTime(b.created_at) ?? 0))
  for (const row of rows) {
    const weightKg = cleanWeight(row.weight_kg)
    if (weightKg == null || !/^\d{4}-\d{2}-\d{2}$/.test(row.date ?? '')) {
      skipped.push({ id: row.id, reason: 'peso ou data inválidos' })
      continue
    }
    byDate.set(row.date, { date: row.date, weightKg, note: clip(row.note, WEIGHT_NOTE_MAX) || null })
  }
  return { weights: [...byDate.values()], report: { source: (data.body_weight_logs ?? []).length, skipped } }
}

// stats/body a partir de todos os pesos, como se fossem registrados um a um (applyWeight).
export function bodyStatsOf(weights) {
  return [...weights].sort((a, b) => (a.date < b.date ? -1 : 1)).reduce((stats, entry) => applyWeight(stats, entry), null)
}

// ---------- suplementos e remédios (fase 10) ----------

// Vocabulário do regime da Praxis -> o do app. Momento ou frequência que o app não conhece vira "qualquer
// hora" / "quando precisar": nada de previsão inventada (o relatório conta quantos).
export const KIND_BY_PRAXIS = { medication: 'medicamento', supplement: 'suplemento' }
export const MOMENT_BY_PRAXIS = {
  wake: 'acordar',
  wake_up: 'acordar',
  waking: 'acordar',
  morning: 'manha',
  breakfast: 'manha',
  lunch: 'almoco',
  afternoon: 'tarde',
  pre_workout: 'pre_treino',
  post_workout: 'pos_treino',
  dinner: 'jantar',
  evening: 'noite',
  night: 'noite',
  bedtime: 'noite',
  anytime: 'livre',
}
export const SCHEDULE_BY_PRAXIS = { daily: 'diario', as_needed: 'quando_precisar' }

// nutrition_regimen_items -> supplements/praxis_<id> como o app grava (buildSupplement). Ativo e pausado
// migram (status -> active); arquivado é apagado na Praxis e fica de fora.
export function mapRegimen(data, { now }) {
  const items = []
  const skipped = []
  const ids = new Map()
  const report = { source: (data.nutrition_regimen_items ?? []).length, clipped: 0, unknownMoment: 0, unknownFrequency: 0 }
  const rows = [...(data.nutrition_regimen_items ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  for (const [index, row] of rows.entries()) {
    const status = String(row.status ?? 'active')
    if (!['active', 'paused'].includes(status)) {
      skipped.push({ id: row.id, name: row.name, reason: status === 'archived' ? 'arquivado' : status })
      continue
    }
    if (!cleanText(row.name)) {
      skipped.push({ id: row.id, name: row.name, reason: 'sem nome' })
      continue
    }
    if (!MOMENT_BY_PRAXIS[row.timing]) report.unknownMoment += 1
    if (!SCHEDULE_BY_PRAXIS[row.frequency]) report.unknownFrequency += 1
    const texts = [
      [row.name, SUPPLEMENT_LIMITS.name],
      [row.dose_label, SUPPLEMENT_LIMITS.dose],
      [row.notes, SUPPLEMENT_LIMITS.note],
    ]
    if (texts.some(([text, max]) => cleanText(text).length > max)) report.clipped += 1
    const form = {
      ...supplementForm(),
      kind: KIND_BY_PRAXIS[row.kind] ?? 'suplemento',
      name: clip(row.name, SUPPLEMENT_LIMITS.name),
      dose: clip(row.dose_label, SUPPLEMENT_LIMITS.dose),
      moment: MOMENT_BY_PRAXIS[row.timing] ?? 'livre',
      scheduleType: SCHEDULE_BY_PRAXIS[row.frequency] ?? 'quando_precisar',
      note: clip(row.notes, SUPPLEMENT_LIMITS.note),
    }
    const order = Number.isInteger(row.sort_order) ? row.sort_order : index
    const id = praxisId(row.id)
    const doc = sanitizeSupplement({ ...buildSupplement(form), active: status === 'active', order })
    items.push({ id, doc: { ...doc, createdAt: toDate(parseTime(row.created_at), now) } })
    ids.set(row.id, id)
  }
  return { items, ids, skipped, report: { ...report, migrated: items.length } }
}

// Meio-dia em Fortaleza (UTC-3) da data: o horário da marcação que veio sem hora.
const noonOf = (date) => Date.parse(`${date}T15:00:00Z`)

// nutrition_regimen_logs (taken = 1) -> supplementDays/<data>.taken[praxis_<item>] = { at }. Duas marcações do
// mesmo item no mesmo dia: vale a primeira. `ids`: id do item na Praxis -> id migrado.
export function mapRegimenLogs(data, { ids }) {
  const days = new Map()
  const report = { source: (data.nutrition_regimen_logs ?? []).length, marks: 0, notTaken: 0, missingItem: 0, invalidDate: 0, repeated: 0 }
  const logs = (data.nutrition_regimen_logs ?? []).map((log, index) => ({ log, index, at: parseTime(log.created_at) }))
  logs.sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || a.index - b.index)
  for (const { log, at } of logs) {
    if (Number(log.taken) !== 1) {
      report.notTaken += 1
      continue
    }
    if (!isDateKey(log.date)) {
      report.invalidDate += 1
      continue
    }
    const itemId = ids.get(log.item_id)
    if (!itemId) {
      report.missingItem += 1
      continue
    }
    if (!days.has(log.date)) days.set(log.date, {})
    const taken = days.get(log.date)
    if (taken[itemId]) {
      report.repeated += 1
      continue
    }
    taken[itemId] = sanitizeMark({ at: at ?? noonOf(log.date), note: log.note })
    report.marks += 1
  }
  report.days = days.size
  return { days, report }
}

// O dia como fica gravado: as marcações do app intactas + as da Praxis (as praxis_* de antes saem).
export function mergeSupplementDay(existing, date, praxisTaken) {
  const kept = Object.fromEntries(Object.entries(takenOf(existing)).filter(([itemId]) => !isPraxisId(itemId)))
  return { date, taken: { ...kept, ...praxisTaken } }
}

const REGIME_PATH = /^(supplements\/|supplementDays\/|stats\/supplements$)/

// Só o regime (--only regime): suplementos, marcações e stats/supplements. É o jeito de trazer o regime para
// quem já migrou o resto: regravar programa, sessões e comida desfaria o que a pessoa editou no app depois.
export function regimeOnly(writes) {
  return writes.filter((write) => REGIME_PATH.test(write.path))
}

// ---------- plano ----------

// O que a migração grava (caminhos relativos a users/{uid}). mode: 'set' (documento praxis_*, regrava),
// 'delete' (praxis_* que saiu do export) e 'guarded' (documento do app: grava só se ninguém mexeu nele
// desde a leitura; data null = apagar).
//
// existing (lido do Firestore pelo script): { sessions: [{ id, ...dados, startedAt/finishedAt em ms }],
// days: { data: dia }, weights: [{ date, weightKg, note }], profile, ids: { coleção: [ids] },
// exerciseStatsIds: [ids], programs: [{ id, name, active }], supplementDays: { data: { date, taken } },
// hasSupplementStats }.
export function planMigration(data, options) {
  const { uid, userName, catalog, curated = [], foodCatalog, existing = {}, now = Date.now(), includeSmoke = false, replaceProfile = false } = options
  const today = localDate(now)
  const writes = []
  const set = (path, doc) => writes.push({ path, mode: 'set', data: doc })
  const guarded = (path, doc) => writes.push({ path, mode: 'guarded', data: doc })

  // Treino
  const resolver = createExerciseResolver(data.workout_exercises ?? [], catalog, curated)
  const { program, report: programReport } = mapProgram(data, { resolve: resolver.resolve, uid, userName, now })
  const sessions = mapSessions(data, { resolve: resolver.resolve, includeSmoke })
  const existingSessions = existing.sessions ?? []
  const appDone = existingSessions.filter((session) => session.status === 'done' && !isPraxisId(session.id))
  const programDays = programDaysOf(existing.programs, program && { id: program.id, days: program.doc.days.length })
  const training = rebuildTraining({ existing: appDone, drafts: sessions.drafts, today, programDays })

  if (program) set(`programs/${program.id}`, program.doc)
  for (const [id, { exercise, row }] of resolver.own) {
    const doc = { ...exercise, createdAt: toDate(parseTime(row.created_at), now) }
    delete doc.id
    set(`exercises/${id}`, doc)
  }
  for (const session of training.sessions) set(`sessions/${session.id}`, sessionDoc(session))

  // Resumos dos exercícios da Praxis (e dos que estavam em sessões praxis_* de uma rodada anterior).
  const touched = new Set(training.sessions.flatMap((session) => [...exercisesById(session).keys()]))
  for (const session of existingSessions) if (isPraxisId(session.id)) for (const id of exercisesById(session).keys()) touched.add(id)
  const statsIds = new Set(existing.exerciseStatsIds ?? [])
  let exerciseStatsWritten = 0
  for (const id of touched) {
    const value = training.exerciseStats[id]
    if (value) {
      guarded(`exerciseStats/${id}`, value)
      exerciseStatsWritten += 1
    } else if (statsIds.has(id)) guarded(`exerciseStats/${id}`, null)
  }
  guarded('stats/training', training.training)
  // Relatórios (fase 5): do zero com as mesmas sessões, como o scripts/rebuild-stats.mjs.
  guarded('stats/reports', buildReports([...appDone, ...training.sessions]))

  // Alimentação
  const foods = mapFoods(data, { foodCatalog, now })
  for (const food of foods.foods) set(`foods/${food.id}`, food.doc)
  const meals = mapMeals(data, { refs: foods.refs, now })
  for (const meal of meals.meals) set(`meals/${meal.id}`, meal.doc)
  const logs = mapFoodLogs(data, { refs: foods.refs })
  const existingDays = existing.days ?? {}
  let daysMerged = 0
  for (const [date, items] of logs.days) {
    const before = existingDays[date]
    if (before && (before.items ?? []).some((item) => !isPraxisId(item?.id))) daysMerged += 1
    guarded(`foodDays/${date}`, mergeDay(before, date, items))
  }
  // Dia que tinha item praxis_ de uma rodada anterior e não tem mais no export.
  for (const [date, day] of Object.entries(existingDays)) {
    if (logs.days.has(date) || !(day.items ?? []).some((item) => isPraxisId(item?.id))) continue
    guarded(`foodDays/${date}`, emptyAfterRemoval(day) ? null : mergeDay(day, date, []))
  }

  const profile = mapProfile((data.nutrition_profile ?? [])[0], { uid, userName })
  let profileStatus = profile.profile ? 'novo' : profile.problem ? 'inválido' : 'sem perfil na Praxis'
  if (profile.profile) {
    if (!existing.profile) guarded('nutrition/profile', profile.profile)
    else if (replaceProfile) {
      guarded('nutrition/profile', profile.profile)
      profileStatus = 'substituído'
    } else profileStatus = sameProfile(existing.profile, profile.profile) ? 'igual' : 'mantido o do app'
  }

  const weights = mapWeights(data)
  const existingWeights = new Map((existing.weights ?? []).map((entry) => [entry.date, entry]))
  let weightsKept = 0
  for (const entry of weights.weights) {
    if (existingWeights.has(entry.date)) {
      weightsKept += 1
      continue
    }
    guarded(`weights/${entry.date}`, { date: entry.date, weightKg: entry.weightKg, note: entry.note })
    existingWeights.set(entry.date, entry)
  }
  if (existingWeights.size) guarded('stats/body', bodyStatsOf([...existingWeights.values()]))

  // Aderência da dieta (fase 5): dos dias como ficam depois desta rodada, com a meta que vale nela.
  const nutrition = buildNutritionStats(Object.values(daysAfter(existingDays, writes)), {
    today,
    goal: goalOf(profile.profile && (!existing.profile || replaceProfile) ? profile.profile : existing.profile),
  })
  if (Object.keys(nutrition.days).length || existing.hasNutritionStats) guarded('stats/nutrition', nutrition)

  // Suplementos e remédios (fase 10): os itens, as marcações por dia (as do app no mesmo dia ficam) e o resumo
  // refeito com os dias como ficam, só dos itens que existem depois desta rodada.
  const regimen = mapRegimen(data, { now })
  for (const item of regimen.items) set(`supplements/${item.id}`, item.doc)
  const marks = mapRegimenLogs(data, { ids: regimen.ids })
  const existingMarks = existing.supplementDays ?? {}
  let markDaysMerged = 0
  for (const [date, taken] of marks.days) {
    const before = existingMarks[date]
    if (Object.keys(takenOf(before)).some((itemId) => !isPraxisId(itemId))) markDaysMerged += 1
    guarded(`supplementDays/${date}`, mergeSupplementDay(before, date, taken))
  }
  // Dia com marcação praxis_* de uma rodada anterior que não está mais no export.
  for (const [date, day] of Object.entries(existingMarks)) {
    if (marks.days.has(date) || !Object.keys(takenOf(day)).some(isPraxisId)) continue
    const merged = mergeSupplementDay(day, date, {})
    guarded(`supplementDays/${date}`, Object.keys(merged.taken).length ? merged : null)
  }
  const supplementIds = [...(existing.ids?.supplements ?? []).filter((id) => !isPraxisId(id)), ...regimen.items.map((item) => item.id)]
  const supplementStats = buildSupplementStats(Object.values(markDaysAfter(existingMarks, writes)), { today, itemIds: supplementIds })
  if (Object.keys(supplementStats.items).length || existing.hasSupplementStats) guarded('stats/supplements', supplementStats)

  // praxis_* de uma rodada anterior que não está mais no plano (export novo ou teste incluído antes).
  const planned = new Set(writes.map((write) => write.path))
  let stale = 0
  for (const collection of OWN_COLLECTIONS) {
    for (const id of existing.ids?.[collection] ?? []) {
      if (!isPraxisId(id) || planned.has(`${collection}/${id}`)) continue
      writes.push({ path: `${collection}/${id}`, mode: 'delete', data: null })
      stale += 1
    }
  }

  const prs = training.sessions.reduce((sum, session) => sum + (session.prs?.length ?? 0), 0)
  const otherActive = (existing.programs ?? []).filter((item) => item.id === existing.activeProgramId && item.id !== program?.id)
  const report = {
    today,
    catalogMatches: resolver.catalogMatches,
    program: programReport,
    otherActive: otherActive.map((item) => item.name),
    sessions: {
      source: (data.workout_sessions ?? []).length,
      migrated: training.sessions.length,
      program: training.sessions.filter((session) => session.dayId !== FREE_ID).length,
      free: training.sessions.filter((session) => session.dayId === FREE_ID).length,
      skipped: sessions.skipped,
      skippedByReason: countBy(sessions.skipped, 'reason'),
      ...sessions.report,
      prs,
      appSessions: appDone.length,
      last: training.training.lastSession,
      list: training.sessions.map((session) => ({
        date: session.date,
        dayName: session.dayName,
        sets: session.totals.sets,
        volumeKg: session.totals.volumeKg,
        prs: session.prs.length,
        durationSec: session.durationSec,
        kind: sessions.report.kindById[session.id],
      })),
    },
    ownExercises: [...resolver.own.values()].map(({ exercise, row }) => ({ id: exercise.id, name: exercise.name, praxis: row.name })),
    exerciseStats: exerciseStatsWritten,
    foods: foods.report,
    meals: meals.report,
    logs: { ...logs.report, daysMerged },
    profile: { status: profileStatus, problem: profile.problem },
    weights: { ...weights.report, migrated: weights.weights.length - weightsKept, kept: weightsKept },
    supplements: {
      ...regimen.report,
      skipped: regimen.skipped,
      medications: regimen.items.filter((item) => item.doc.kind === 'medicamento').length,
      asNeeded: regimen.items.filter((item) => item.doc.schedule.type === 'quando_precisar').length,
      paused: regimen.items.filter((item) => !item.doc.active).length,
    },
    marks: { ...marks.report, daysMerged: markDaysMerged },
    supplementStatsItems: Object.keys(supplementStats.items).length,
    water: (data.nutrition_water_logs ?? []).length,
    nutritionDays: Object.keys(nutrition.days).length,
    stale,
  }
  return { writes, report }
}

// Dias de cada programa: os do app (lidos) e o da Praxis, quando migrado nesta rodada.
function programDaysOf(programs = [], migrated = null) {
  const out = {}
  for (const program of programs) if (Number.isInteger(program.days)) out[program.id] = program.days
  if (migrated) out[migrated.id] = migrated.days
  return out
}

// Os dias (de comida ou de marcações) depois das gravações do plano (null = dia apagado).
function daysAfter(existingDays, writes, collection = 'foodDays') {
  const days = { ...existingDays }
  for (const write of writes) {
    if (!write.path.startsWith(`${collection}/`)) continue
    const date = write.path.slice(collection.length + 1)
    if (write.data) days[date] = write.data
    else delete days[date]
  }
  return days
}

const markDaysAfter = (existingMarks, writes) => daysAfter(existingMarks, writes, 'supplementDays')

function emptyAfterRemoval(day) {
  const kept = (day.items ?? []).filter((item) => !isPraxisId(item?.id))
  return !kept.length && !(day.waterMl > 0) && !day.goalSnapshot
}

function sameProfile(a, b) {
  const keys = ['sex', 'birthYear', 'heightCm', 'activity', 'goal', 'targetKcal', 'targetProteinG', 'targetCarbsG', 'targetFatG', 'targetFiberG', 'targetWaterMl', 'targetWeightKg']
  return keys.every((key) => (a?.[key] ?? null) === (b?.[key] ?? null))
}

// --undo: apaga os praxis_*, tira os itens e as marcações praxis_* dos dias (o dia que só tinha eles some) e
// refaz os resumos com o que sobrou. Peso e meta (sem prefixo) ficam: o relatório avisa.
export function planUndo({ existing = {}, now = Date.now() }) {
  const today = localDate(now)
  const writes = []
  const counts = {}
  for (const collection of OWN_COLLECTIONS) {
    const ids = (existing.ids?.[collection] ?? []).filter(isPraxisId)
    counts[collection] = ids.length
    for (const id of ids) writes.push({ path: `${collection}/${id}`, mode: 'delete', data: null })
  }
  let daysChanged = 0
  let daysRemoved = 0
  let itemsRemoved = 0
  for (const [date, day] of Object.entries(existing.days ?? {})) {
    const praxisItems = (day.items ?? []).filter((item) => isPraxisId(item?.id))
    if (!praxisItems.length) continue
    itemsRemoved += praxisItems.length
    if (emptyAfterRemoval(day)) {
      daysRemoved += 1
      writes.push({ path: `foodDays/${date}`, mode: 'guarded', data: null })
    } else {
      daysChanged += 1
      writes.push({ path: `foodDays/${date}`, mode: 'guarded', data: mergeDay(day, date, []) })
    }
  }
  const sessions = existing.sessions ?? []
  const remaining = sessions.filter((session) => session.status === 'done' && !isPraxisId(session.id))
  const training = rebuildTraining({ existing: remaining, today, programDays: programDaysOf((existing.programs ?? []).filter((program) => !isPraxisId(program.id))) })
  const statsIds = new Set(existing.exerciseStatsIds ?? [])
  const touched = new Set(sessions.filter((session) => isPraxisId(session.id)).flatMap((session) => [...exercisesById(session).keys()]))
  let statsRemoved = 0
  for (const id of touched) {
    const value = training.exerciseStats[id]
    if (value) writes.push({ path: `exerciseStats/${id}`, mode: 'guarded', data: value })
    else if (statsIds.has(id)) {
      writes.push({ path: `exerciseStats/${id}`, mode: 'guarded', data: null })
      statsRemoved += 1
    }
  }
  if (counts.sessions || existing.hasTrainingStats) writes.push({ path: 'stats/training', mode: 'guarded', data: training.training })
  // Relatórios e aderência da dieta refeitos com o que sobrou (as mesmas funções do app).
  if (counts.sessions || existing.hasReportsStats) writes.push({ path: 'stats/reports', mode: 'guarded', data: buildReports(remaining) })
  if (itemsRemoved || existing.hasNutritionStats) {
    const nutrition = buildNutritionStats(Object.values(daysAfter(existing.days ?? {}, writes)), { today, goal: goalOf(existing.profile) })
    writes.push({ path: 'stats/nutrition', mode: 'guarded', data: nutrition })
  }
  // Marcações: saem as praxis_* (o dia que só tinha elas some) e o resumo é refeito com o que sobrou.
  let marksRemoved = 0
  let markDaysRemoved = 0
  for (const [date, day] of Object.entries(existing.supplementDays ?? {})) {
    const praxisMarks = Object.keys(takenOf(day)).filter(isPraxisId)
    if (!praxisMarks.length) continue
    marksRemoved += praxisMarks.length
    const merged = mergeSupplementDay(day, date, {})
    if (!Object.keys(merged.taken).length) markDaysRemoved += 1
    writes.push({ path: `supplementDays/${date}`, mode: 'guarded', data: Object.keys(merged.taken).length ? merged : null })
  }
  if (counts.supplements || marksRemoved || existing.hasSupplementStats) {
    const itemIds = (existing.ids?.supplements ?? []).filter((id) => !isPraxisId(id))
    writes.push({ path: 'stats/supplements', mode: 'guarded', data: buildSupplementStats(Object.values(markDaysAfter(existing.supplementDays ?? {}, writes)), { today, itemIds }) })
  }
  return {
    writes,
    report: {
      today,
      counts,
      daysChanged,
      daysRemoved,
      itemsRemoved,
      statsRemoved,
      remainingSessions: remaining.length,
      keptWeights: (existing.weights ?? []).length,
      keptProfile: Boolean(existing.profile),
      marksRemoved,
      markDaysRemoved,
    },
  }
}
