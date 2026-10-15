// Suplementos e remédios (sem Firebase), testados em model.test.js. Item em users/{uid}/supplements/{id};
// as marcações de um dia em users/{uid}/supplementDays/{YYYY-MM-DD} = { date, taken: { itemId: { at } } }.
// O app guarda o que a pessoa escreveu: dose em texto, sem sugerir nem calcular dose.
import { weekdayIndex } from '../training/dates.js'

// Mesmos tetos de firestore.rules (nome 80, dose 60, observação 140, ordem até 999, 60 marcações no dia).
export const LIMITS = { name: 80, dose: 60, note: 140, order: 999, items: 40, dayMarks: 60 }

export const KINDS = [
  { id: 'suplemento', label: 'Suplemento' },
  { id: 'medicamento', label: 'Remédio' },
]

// Na ordem do dia (é a ordem dos grupos no Hoje).
export const MOMENTS = [
  { id: 'acordar', label: 'Ao acordar' },
  { id: 'manha', label: 'Manhã' },
  { id: 'almoco', label: 'Almoço' },
  { id: 'tarde', label: 'Tarde' },
  { id: 'pre_treino', label: 'Pré-treino' },
  { id: 'pos_treino', label: 'Pós-treino' },
  { id: 'jantar', label: 'Jantar' },
  { id: 'noite', label: 'Noite' },
  { id: 'livre', label: 'Qualquer hora' },
]

export const SCHEDULES = [
  { id: 'diario', label: 'Todo dia' },
  { id: 'dias', label: 'Dias da semana' },
  { id: 'quando_precisar', label: 'Quando precisar' },
]

// Dias da semana como no resto do app: 0 = segunda ... 6 = domingo (weekdayIndex).
export const WEEKDAYS = [
  { id: 0, short: 'Seg', long: 'segunda' },
  { id: 1, short: 'Ter', long: 'terça' },
  { id: 2, short: 'Qua', long: 'quarta' },
  { id: 3, short: 'Qui', long: 'quinta' },
  { id: 4, short: 'Sex', long: 'sexta' },
  { id: 5, short: 'Sáb', long: 'sábado' },
  { id: 6, short: 'Dom', long: 'domingo' },
]

export const MEDICATION_NOTICE = 'Siga a orientação do seu médico.'

const KIND_IDS = KINDS.map((kind) => kind.id)
const MOMENT_IDS = MOMENTS.map((moment) => moment.id)
const SCHEDULE_IDS = SCHEDULES.map((schedule) => schedule.id)

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

export const kindLabel = (id) => KINDS.find((kind) => kind.id === id)?.label ?? 'Suplemento'
export const momentLabel = (id) => MOMENTS.find((moment) => moment.id === id)?.label ?? 'Qualquer hora'
export const isMedication = (item) => item?.kind === 'medicamento'

// ---------- frequência ----------

// Dias da semana válidos, sem repetir, em ordem.
export function cleanDays(days) {
  if (!Array.isArray(days)) return []
  return [...new Set(days.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort((a, b) => a - b)
}

// { type: 'diario' } | { type: 'quando_precisar' } | { type: 'dias', days: [...] }. Dias da semana sem dia
// nenhum não é frequência (null): o formulário pede para escolher.
export function cleanSchedule(schedule) {
  const type = SCHEDULE_IDS.includes(schedule?.type) ? schedule.type : 'diario'
  if (type !== 'dias') return { type }
  const days = cleanDays(schedule.days)
  if (!days.length) return null
  return { type, days }
}

// O dia está na frequência (sem olhar se o item está ativo): 'diario' sempre, 'dias' no dia da semana.
export function scheduledOn(schedule, date) {
  if (schedule?.type === 'diario') return true
  if (schedule?.type === 'dias') return cleanDays(schedule.days).includes(weekdayIndex(date))
  return false
}

// Previsto para o dia: ativo e na frequência. "Quando precisar" nunca é previsto.
export function isDueOn(item, date) {
  return Boolean(item?.active) && scheduledOn(item.schedule, date)
}

export function isAsNeeded(item) {
  return item?.schedule?.type === 'quando_precisar'
}

function joinWords(list) {
  if (list.length <= 1) return list.join('')
  return `${list.slice(0, -1).join(', ')} e ${list.at(-1)}`
}

// "Todo dia", "Quando precisar", "Seg, Qua e Sex", "Seg a Sex", "Sáb e Dom".
export function scheduleLabel(schedule) {
  if (schedule?.type === 'quando_precisar') return 'Quando precisar'
  if (schedule?.type !== 'dias') return 'Todo dia'
  const days = cleanDays(schedule.days)
  if (days.length === 7) return 'Todo dia'
  if (days.length >= 3 && days.every((day, index) => index === 0 || day === days[index - 1] + 1)) {
    return `${WEEKDAYS[days[0]].short} a ${WEEKDAYS[days.at(-1)].short}`
  }
  return joinWords(days.map((day) => WEEKDAYS[day].short))
}

// Linha de baixo do item: "5 g · Manhã · Todo dia" (sem dose, começa no momento).
export function itemLine(item, { moment = true, schedule = true } = {}) {
  return [item.dose, moment ? momentLabel(item.moment) : null, schedule ? scheduleLabel(item.schedule) : null].filter(Boolean).join(' · ')
}

// ---------- formulário ----------

export function supplementForm(item = null) {
  return {
    kind: KIND_IDS.includes(item?.kind) ? item.kind : 'suplemento',
    name: item?.name ?? '',
    dose: item?.dose ?? '',
    moment: MOMENT_IDS.includes(item?.moment) ? item.moment : 'manha',
    scheduleType: SCHEDULE_IDS.includes(item?.schedule?.type) ? item.schedule.type : 'diario',
    days: item?.schedule?.type === 'dias' ? cleanDays(item.schedule.days) : [],
    note: item?.note ?? '',
  }
}

export function supplementProblem(form) {
  const name = clean(form.name, 200)
  if (!name) return 'Dê um nome.'
  if (name.length > LIMITS.name) return `Nome muito longo. Use até ${LIMITS.name} caracteres.`
  if (clean(form.dose, 200).length > LIMITS.dose) return `Dose muito longa. Use até ${LIMITS.dose} caracteres.`
  if (clean(form.note, 400).length > LIMITS.note) return `Observação muito longa. Use até ${LIMITS.note} caracteres.`
  if (!KIND_IDS.includes(form.kind)) return 'Escolha se é suplemento ou remédio.'
  if (!MOMENT_IDS.includes(form.moment)) return 'Escolha o momento do dia.'
  if (form.scheduleType === 'dias' && !cleanDays(form.days).length) return 'Escolha pelo menos um dia da semana.'
  return null
}

// O que o formulário grava (o app põe active, order e as datas).
export function buildSupplement(form) {
  return {
    kind: KIND_IDS.includes(form.kind) ? form.kind : 'suplemento',
    name: clean(form.name, LIMITS.name),
    dose: clean(form.dose, LIMITS.dose),
    moment: MOMENT_IDS.includes(form.moment) ? form.moment : 'livre',
    schedule: cleanSchedule({ type: form.scheduleType, days: form.days }) ?? { type: 'diario' },
    note: clean(form.note, LIMITS.note) || null,
  }
}

// Antes de gravar: só as chaves do documento, nos limites de firestore.rules.
export function sanitizeSupplement(item) {
  const order = Number.isInteger(item.order) ? Math.min(LIMITS.order, Math.max(0, item.order)) : 0
  return {
    kind: KIND_IDS.includes(item.kind) ? item.kind : 'suplemento',
    name: clean(item.name, LIMITS.name) || 'Sem nome',
    dose: clean(item.dose, LIMITS.dose),
    moment: MOMENT_IDS.includes(item.moment) ? item.moment : 'livre',
    schedule: cleanSchedule(item.schedule) ?? { type: 'diario' },
    note: clean(item.note, LIMITS.note) || null,
    active: item.active !== false,
    order,
  }
}

// ---------- lista ----------

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' })

// Na ordem da lista (order); empate pelo nome.
export function sortItems(items) {
  return [...(items ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || collator.compare(a.name ?? '', b.name ?? ''))
}

// Próxima posição no fim da lista.
export function nextOrder(items) {
  const orders = (items ?? []).map((item) => item.order).filter(Number.isInteger)
  return orders.length ? Math.min(LIMITS.order, Math.max(...orders) + 1) : 0
}

// Subir ou descer um item da lista (já ordenada): a lista inteira fica 0, 1, 2... e só o que mudou de
// posição é gravado. [] quando não dá para mover.
export function reorder(items, index, direction) {
  const target = index + direction
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return []
  const next = [...items]
  next[index] = items[target]
  next[target] = items[index]
  return next.map((item, position) => ({ id: item.id, order: position })).filter((change, position) => next[position].order !== change.order)
}

// ---------- marcações do dia ----------

const finite = (value) => (Number.isFinite(value) && value >= 0 ? value : 0)

// Uma marcação como vai para o documento: quando (ms) e, se tiver, a observação.
export function sanitizeMark(entry) {
  const out = { at: Math.round(finite(entry?.at)) }
  const note = clean(entry?.note, LIMITS.note)
  if (note) out.note = note
  return out
}

// As marcações válidas do dia (o mapa pode ter chave de item apagado: fica, mas não aparece).
export function takenOf(day) {
  const taken = day?.taken
  if (!taken || typeof taken !== 'object' || Array.isArray(taken)) return {}
  return Object.fromEntries(Object.entries(taken).filter(([, entry]) => entry && typeof entry === 'object' && !Array.isArray(entry)))
}

export function emptySupplementDay(date) {
  return { date, taken: {} }
}

// Marcar (entry = { at }) ou desmarcar (null) um item no dia.
export function setMark(day, itemId, entry) {
  const taken = { ...takenOf(day) }
  if (entry) taken[itemId] = sanitizeMark(entry)
  else delete taken[itemId]
  return { ...day, taken }
}

// ---------- o dia no Hoje ----------

// Itens previstos para o dia, por momento (na ordem do dia), e os "quando precisar" à parte. `due` e `done`
// contam só os previstos: o "3 de 5" do Hoje. Pausado não aparece.
export function dayPlan(items, day, date) {
  const taken = takenOf(day)
  const sorted = sortItems(items).filter((item) => item.active)
  const entry = (item) => ({ item, taken: Boolean(taken[item.id]), at: taken[item.id]?.at ?? null })
  const groups = MOMENTS.map((moment) => ({ ...moment, entries: sorted.filter((item) => item.moment === moment.id && isDueOn(item, date)).map(entry) })).filter((group) => group.entries.length)
  const dueEntries = groups.flatMap((group) => group.entries)
  return {
    groups,
    asNeeded: sorted.filter(isAsNeeded).map(entry),
    due: dueEntries.length,
    done: dueEntries.filter((item) => item.taken).length,
    // Tem itens ativos, mas nenhum previsto hoje (ex.: só às segundas).
    restDay: sorted.length > 0 && !dueEntries.length,
  }
}
