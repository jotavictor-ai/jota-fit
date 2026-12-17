// Regras puras do programa de treino (sem Firebase), testadas em model.test.js.
import { toMillis } from '../invite-model.js'
import { isTrainingBlock } from './blocks.js'

// Programa = { name, goal, days: [{ id, name, focus, items: [item] }] }.
// Item = { id, exerciseId, ex (snapshot do exercício), sets, repMin, repMax, loadKg?, durationSec?,
//          distanceM?, restSec, groupId?, note?, videoUrl? }. Bi-set = itens seguidos com o mesmo groupId.

export const LIMITS = {
  programName: 80,
  goal: 80,
  plan: 40,
  days: 14,
  dayName: 40,
  focus: 60,
  items: 30,
  note: 140,
  // Mesmo teto que firestore.rules aplica em `videoUrls`.
  videos: 100,
  sets: [1, 20],
  reps: [1, 100],
  loadKg: [0, 999],
  durationSec: [5, 10800],
  distanceM: [10, 100000],
  restSec: [0, 600],
}

export const REST_CHOICES = [30, 45, 60, 90, 120, 180]
export const DAY_SPLITS = ['push', 'pull', 'legs']

// Tempo de execução de uma série por repetições, para a duração estimada.
const WORK_SECONDS = 40
// Distância vira tempo a ~10 km/h (6 min/km).
const SECONDS_PER_METER = 0.36

// ---------- ids ----------

export function newId(prefix, cryptoImpl = globalThis.crypto) {
  const bytes = new Uint8Array(6)
  cryptoImpl.getRandomValues(bytes)
  return prefix + Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

// ---------- formatação ----------

const NUMBER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

export function formatNumber(value) {
  return NUMBER.format(value)
}

export function formatKg(kg) {
  return `${NUMBER.format(kg)} kg`
}

// 30 -> "30 s", 90 -> "1 min 30 s", 1200 -> "20 min"
export function formatSeconds(total) {
  const seconds = Math.max(0, Math.round(total ?? 0))
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`
}

export function formatDistance(meters) {
  return meters >= 1000 ? `${NUMBER.format(meters / 1000)} km` : `${NUMBER.format(meters)} m`
}

export function repRange({ repMin, repMax }) {
  if (repMax == null || repMax === repMin) return `${repMin}`
  return `${repMin}–${repMax}`
}

function hasLoad(item) {
  return typeof item.loadKg === 'number' && item.loadKg > 0
}

// Esquema compacto em duas partes: a principal vai em fonte display, a carga ao lado.
// "3 × 8–10" + "40 kg" | "4 × 30 s" | "20 min" | "3 × 12"
export function schemeParts(item) {
  const tracking = item.ex?.tracking ?? 'reps'
  const sets = item.sets ?? 1
  let main
  if (tracking === 'duration') {
    const time = formatSeconds(item.durationSec ?? 0)
    main = sets > 1 ? `${sets} × ${time}` : time
  } else if (tracking === 'distance') {
    const distance = formatDistance(item.distanceM ?? 0)
    main = sets > 1 ? `${sets} × ${distance}` : distance
  } else {
    main = `${sets} × ${repRange(item)}`
  }
  return { main, load: hasLoad(item) ? formatKg(item.loadKg) : null }
}

export function formatScheme(item) {
  const { main, load } = schemeParts(item)
  return load ? `${main} · ${load}` : main
}

// ---------- duração e resumo ----------

export function itemSeconds(item) {
  const tracking = item.ex?.tracking ?? 'reps'
  const sets = item.sets ?? 1
  let work = WORK_SECONDS
  if (tracking === 'duration') work = item.durationSec ?? WORK_SECONDS
  if (tracking === 'distance') work = Math.round((item.distanceM ?? 0) * SECONDS_PER_METER)
  return sets * (work + (item.restSec ?? 0))
}

export function dayMinutes(day) {
  const seconds = (day?.items ?? []).reduce((sum, item) => sum + itemSeconds(item), 0)
  return Math.round(seconds / 60)
}

export function daySummary(day) {
  const items = day?.items ?? []
  const primary = []
  const secondary = []
  for (const item of items) {
    for (const muscle of item.ex?.primary ?? []) if (!primary.includes(muscle)) primary.push(muscle)
  }
  for (const item of items) {
    for (const muscle of item.ex?.secondary ?? []) {
      if (!primary.includes(muscle) && !secondary.includes(muscle)) secondary.push(muscle)
    }
  }
  return {
    exercises: items.length,
    sets: items.reduce((sum, item) => sum + (item.sets ?? 0), 0),
    minutes: dayMinutes(day),
    primary,
    secondary,
  }
}

// ---------- bi-set, tri-set ----------

export function groupLabel(size) {
  if (size === 2) return 'BI-SET'
  if (size === 3) return 'TRI-SET'
  return 'CIRCUITO'
}

// Posição do item no grupo, para desenhar a linha: null | 'start' | 'middle' | 'end'.
export function groupPosition(items, index) {
  const groupId = items[index]?.groupId
  if (!groupId) return null
  const before = items[index - 1]?.groupId === groupId
  const after = items[index + 1]?.groupId === groupId
  if (before && after) return 'middle'
  if (after) return 'start'
  if (before) return 'end'
  return null
}

export function groupSize(items, index) {
  const [start, end] = blockAt(items, index)
  return items[index]?.groupId ? end - start + 1 : 1
}

function withoutGroup(item) {
  if (!('groupId' in item)) return item
  const copy = { ...item }
  delete copy.groupId
  return copy
}

// Grupo válido = 2 ou mais itens seguidos. Grupo partido ganha id novo; grupo de 1 deixa de ser grupo.
export function normalizeGroups(items) {
  const out = []
  const seen = new Set()
  let i = 0
  while (i < items.length) {
    const groupId = items[i].groupId
    let j = i
    if (groupId) while (j + 1 < items.length && items[j + 1].groupId === groupId) j += 1
    const run = items.slice(i, j + 1)
    if (!groupId || run.length === 1) {
      out.push(...run.map(withoutGroup))
    } else {
      const id = seen.has(groupId) ? `${groupId}${i}` : groupId
      seen.add(id)
      out.push(...run.map((item) => (item.groupId === id ? item : { ...item, groupId: id })))
    }
    i = j + 1
  }
  return out
}

// Bloco = o grupo inteiro (bi-set anda junto) ou o item sozinho.
export function blockAt(items, index) {
  const groupId = items[index]?.groupId
  let start = index
  let end = index
  if (groupId) {
    while (items[start - 1]?.groupId === groupId) start -= 1
    while (items[end + 1]?.groupId === groupId) end += 1
  }
  return [start, end]
}

export function isJoinedWithNext(items, index) {
  const groupId = items[index]?.groupId
  return Boolean(groupId) && items[index + 1]?.groupId === groupId
}

// "Juntar com o próximo": o bloco deste item e o bloco seguinte viram um grupo só.
export function joinWithNext(items, index, makeId = () => newId('g')) {
  if (index < 0 || index >= items.length - 1 || isJoinedWithNext(items, index)) return items
  const [start] = blockAt(items, index)
  const [, nextEnd] = blockAt(items, index + 1)
  const groupId = items[index].groupId ?? items[index + 1].groupId ?? makeId()
  return items.map((item, i) => (i >= start && i <= nextEnd ? { ...item, groupId } : item))
}

// "Separar do próximo": o grupo se parte entre este item e o seguinte.
export function splitFromNext(items, index, makeId = () => newId('g')) {
  if (!isJoinedWithNext(items, index)) return items
  const groupId = items[index].groupId
  const [, end] = blockAt(items, index)
  const tail = makeId()
  return normalizeGroups(items.map((item, i) => (i > index && i <= end && item.groupId === groupId ? { ...item, groupId: tail } : item)))
}

export function removeItem(items, index) {
  return normalizeGroups(items.filter((_, i) => i !== index))
}

export function updateItem(items, index, patch) {
  return items.map((item, i) => (i === index ? { ...item, ...patch } : item))
}

// Subir/descer: dentro do grupo troca de lugar com o vizinho; na borda, o bloco inteiro pula o bloco vizinho.
// Devolve a lista e a nova posição do item (para o foco acompanhar).
export function moveItem(items, index, direction) {
  const neighbor = index + direction
  if (neighbor < 0 || neighbor >= items.length) return { items, index }
  const item = items[index]
  if (item.groupId && items[neighbor].groupId === item.groupId) {
    const next = [...items]
    next[index] = items[neighbor]
    next[neighbor] = item
    return { items: next, index: neighbor }
  }
  const [start, end] = blockAt(items, index)
  const other = direction < 0 ? start - 1 : end + 1
  if (other < 0 || other >= items.length) return { items, index }
  const [otherStart, otherEnd] = blockAt(items, other)
  const block = items.slice(start, end + 1)
  const otherBlock = items.slice(otherStart, otherEnd + 1)
  if (direction < 0) {
    return {
      items: [...items.slice(0, otherStart), ...block, ...otherBlock, ...items.slice(end + 1)],
      index: index - otherBlock.length,
    }
  }
  return {
    items: [...items.slice(0, start), ...otherBlock, ...block, ...items.slice(otherEnd + 1)],
    index: index + otherBlock.length,
  }
}

// ---------- dias ----------

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

export function nextDayName(days) {
  const used = new Set(days.map((day) => /^Treino ([A-Z])$/.exec(day.name)?.[1]).filter(Boolean))
  const letter = [...LETTERS].find((candidate) => !used.has(candidate))
  return `Treino ${letter ?? days.length + 1}`
}

export function createDay(days, makeId = () => newId('d')) {
  return { id: makeId(), name: nextDayName(days), focus: '', items: [] }
}

export function addDay(days, makeId) {
  if (days.length >= LIMITS.days) return days
  return [...days, createDay(days, makeId)]
}

export function updateDay(days, index, patch) {
  return days.map((day, i) => (i === index ? { ...day, ...patch } : day))
}

export function removeDay(days, index) {
  return days.filter((_, i) => i !== index)
}

export function moveDay(days, index, direction) {
  const target = index + direction
  if (target < 0 || target >= days.length) return days
  const next = [...days]
  next[index] = days[target]
  next[target] = days[index]
  return next
}

// Cópia logo depois do original, com ids novos (os grupos continuam juntos, com ids novos também).
export function duplicateDay(days, index, makeId = (prefix) => newId(prefix)) {
  if (days.length >= LIMITS.days || !days[index]) return days
  const source = days[index]
  const groupIds = new Map()
  const items = source.items.map((item) => {
    const copy = { ...item, id: makeId('i') }
    if (item.groupId) {
      if (!groupIds.has(item.groupId)) groupIds.set(item.groupId, makeId('g'))
      copy.groupId = groupIds.get(item.groupId)
    }
    return copy
  })
  const name = `${source.name} (cópia)`.slice(0, LIMITS.dayName)
  const copy = { ...source, id: makeId('d'), name, items }
  return [...days.slice(0, index + 1), copy, ...days.slice(index + 1)]
}

// ---------- itens ----------

// O que vai junto no item: o aluno não precisa ler a biblioteca de ninguém.
export function snapshotOf(exercise) {
  const ex = {
    name: exercise.name,
    group: exercise.group,
    primary: [...(exercise.primary ?? [])],
    secondary: [...(exercise.secondary ?? [])],
    view: exercise.view,
    focus: exercise.focus,
    equipment: exercise.equipment,
    tracking: exercise.tracking,
  }
  if (exercise.custom) {
    ex.custom = true
    if (exercise.steps?.length) ex.steps = exercise.steps.slice(0, 20)
  }
  return ex
}

export function defaultsFor(ex) {
  if (ex.tracking === 'duration') {
    return ex.group === 'Cardio' ? { sets: 1, durationSec: 1200, restSec: 0 } : { sets: 3, durationSec: 30, restSec: 60 }
  }
  if (ex.tracking === 'distance') return { sets: 1, distanceM: 1000, restSec: 0 }
  if (ex.tracking === 'reps') return { sets: 3, repMin: 10, repMax: 12, restSec: 60 }
  return { sets: 3, repMin: 8, repMax: 12, restSec: 90 }
}

export function createItem(exercise, makeId = () => newId('i')) {
  const ex = snapshotOf(exercise)
  return { id: makeId(), exerciseId: exercise.id, ex, ...defaultsFor(ex) }
}

// "Adicionar ao meu treino" (árvore de skills): o exercício entra no fim do dia pedido (ou do primeiro; sem dia
// nenhum, cria o Treino A), sem repetir se o dia já tem. Devolve { days, dayId, result: 'added' | 'already' | 'full' }.
export function includeExercise(days, exercise, dayId, makeId) {
  const list = days.length ? days : [createDay([], makeId && (() => makeId('d')))]
  const index = Math.max(0, list.findIndex((day) => day.id === dayId))
  const day = list[index]
  if (day.items.some((item) => item.exerciseId === exercise.id)) return { days: list, dayId: day.id, result: 'already' }
  if (day.items.length >= LIMITS.items) return { days: list, dayId: day.id, result: 'full' }
  const item = createItem(exercise, makeId && (() => makeId('i')))
  return { days: updateDay(list, index, { items: [...day.items, item] }), dayId: day.id, result: 'added' }
}

export function clamp(value, [min, max]) {
  return Math.min(max, Math.max(min, value))
}

function cleanNumber(value, range, step = 1) {
  const number = typeof value === 'string' ? Number(value.replace(',', '.')) : value
  if (typeof number !== 'number' || !Number.isFinite(number)) return null
  return clamp(Math.round(number / step) * step, range)
}

// Item pronto para gravar: números no intervalo, só os campos do tipo de registro, nada undefined.
export function sanitizeItem(item) {
  const tracking = item.ex?.tracking ?? 'reps'
  const clean = {
    id: item.id,
    exerciseId: item.exerciseId,
    ex: item.ex,
    sets: cleanNumber(item.sets, LIMITS.sets) ?? 1,
    restSec: cleanNumber(item.restSec, LIMITS.restSec) ?? 0,
  }
  if (tracking === 'duration') {
    clean.durationSec = cleanNumber(item.durationSec, LIMITS.durationSec) ?? 30
  } else if (tracking === 'distance') {
    clean.distanceM = cleanNumber(item.distanceM, LIMITS.distanceM) ?? 1000
  } else {
    const repMin = cleanNumber(item.repMin, LIMITS.reps) ?? 8
    const repMax = cleanNumber(item.repMax, LIMITS.reps) ?? repMin
    clean.repMin = Math.min(repMin, repMax)
    clean.repMax = Math.max(repMin, repMax)
  }
  const load = cleanNumber(item.loadKg, LIMITS.loadKg, 0.25)
  if (load) clean.loadKg = load
  if (item.groupId) clean.groupId = item.groupId
  if (isTrainingBlock(item.block)) clean.block = item.block
  const note = cleanText(item.note).slice(0, LIMITS.note)
  if (note) clean.note = note
  const videoUrl = normalizeVideoUrl(item.videoUrl)
  if (videoUrl && isValidVideoUrl(videoUrl)) clean.videoUrl = videoUrl
  return clean
}

export function cleanText(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------- vídeo ----------

// Mesmo padrão que firestore.rules valida em `videoUrls`.
const VIDEO_PATTERN = /^https:\/\/((www|m)\.)?(youtube\.com|youtu\.be|instagram\.com)\/\S{0,280}$/
const VIDEO_HOSTS = /^((www|m)\.)?(youtube\.com|youtu\.be|instagram\.com)$/

export function isValidVideoUrl(value) {
  return typeof value === 'string' && VIDEO_PATTERN.test(value)
}

// Colado do jeito que vier ("youtu.be/x", "http://YouTube.com/..."): devolve a forma que as regras aceitam.
export function normalizeVideoUrl(input) {
  const raw = String(input ?? '').trim()
  if (!raw) return ''
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`
  try {
    const url = new URL(withScheme)
    if (url.protocol === 'http:' && VIDEO_HOSTS.test(url.hostname)) url.protocol = 'https:'
    return url.href
  } catch {
    return raw
  }
}

export function videoProblem(input) {
  const url = normalizeVideoUrl(input)
  if (!url || isValidVideoUrl(url)) return null
  return 'Use um link do YouTube ou do Instagram.'
}

export function videoUrlsOf(days) {
  const urls = new Set()
  for (const day of days ?? []) for (const item of day.items ?? []) if (isValidVideoUrl(item.videoUrl)) urls.add(item.videoUrl)
  return [...urls]
}

// Só abre link que passou nas regras (está no espelho validado) e no padrão do app.
export function playableVideo(item, program) {
  const url = item?.videoUrl
  if (!isValidVideoUrl(url)) return null
  return program?.videoUrls?.includes(url) ? url : null
}

// ---------- programa ----------

export function createDraft() {
  return { name: '', goal: '', days: [createDay([])] }
}

export function sanitizeProgram(program) {
  const days = (program.days ?? []).slice(0, LIMITS.days).map((day) => ({
    id: day.id,
    name: cleanText(day.name).slice(0, LIMITS.dayName),
    focus: cleanText(day.focus).slice(0, LIMITS.focus),
    ...(DAY_SPLITS.includes(day.split) && { split: day.split }),
    ...(typeof day.ladderTrack === 'string' && day.ladderTrack.length > 0 && day.ladderTrack.length <= 32 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(day.ladderTrack) && { ladderTrack: day.ladderTrack }),
    items: normalizeGroups((day.items ?? []).slice(0, LIMITS.items).map(sanitizeItem)),
  }))
  const goal = cleanText(program.goal).slice(0, LIMITS.goal)
  const plan = typeof program.plan === 'string' ? cleanText(program.plan).slice(0, LIMITS.plan) : ''
  return { name: cleanText(program.name).slice(0, LIMITS.programName), goal: goal || null, ...(plan && { plan }), days, videoUrls: videoUrlsOf(days) }
}

// Primeiro problema que impede salvar, em PT-BR (null = pode salvar).
export function programProblem(program) {
  const name = cleanText(program.name)
  if (!name) return 'Dê um nome ao programa.'
  if (name.length > LIMITS.programName) return `Nome do programa: até ${LIMITS.programName} caracteres.`
  if (cleanText(program.goal).length > LIMITS.goal) return `Objetivo: até ${LIMITS.goal} caracteres.`
  if ((program.days ?? []).length > LIMITS.days) return `Até ${LIMITS.days} dias por programa.`
  for (const day of program.days ?? []) {
    if (!cleanText(day.name)) return 'Todo dia precisa de um nome.'
    if ((day.items ?? []).length > LIMITS.items) return `${day.name}: até ${LIMITS.items} exercícios por dia.`
    for (const item of day.items ?? []) {
      if (videoProblem(item.videoUrl)) return `${item.ex?.name ?? 'Exercício'}: o link de vídeo precisa ser do YouTube ou do Instagram.`
    }
  }
  if (sanitizeProgram(program).videoUrls.length > LIMITS.videos) return `Até ${LIMITS.videos} links de vídeo por programa.`
  return null
}

// Mais de um programa ativo (gravações ao mesmo tempo em dois aparelhos): vale o editado por último.
// Gravação ainda pendente no aparelho (sem data do servidor) é a mais nova.
export function pickActive(programs) {
  const updated = (program) => toMillis(program.updatedAt) ?? Infinity
  let latest = null
  for (const program of programs) if (!latest || updated(program) > updated(latest)) latest = program
  return latest
}

// Mesmo conteúdo? (para o estado "Salvo" / "Alterações não salvas")
export function sameProgram(a, b) {
  return JSON.stringify(sanitizeProgram(a)) === JSON.stringify(sanitizeProgram(b))
}
