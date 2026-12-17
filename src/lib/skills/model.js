// Árvore v2. users/{uid}/skills/progress guarda skills por id, xp, level, lastSkill e updatedAt.
// Entrada = { status: 'em_progresso' | 'aguardando_tecnica' | 'conquistada', best, attempts, achievedAt?, validatedBy? }.
// Tentativa = { date, value, sets, assist?, checked?, note? }. assist guarda as faixas da série. checked guarda
// os índices dos itens de técnica confirmados nesta tentativa. best mantém a marca elegível com unit e sem note,
// mesmo quando sai das últimas 20 tentativas. Ausência de assist significa sem elástico.
// Em aguardando_tecnica, achievedAt é o dia em que a marca foi apresentada. Só a técnica confirmada pelo dono
// ou validatedBy do personal libera o caminho. A assinatura técnica guarda a marca conferida e seus itens em
// validatedBy.technique. Uma conquista do dono com vínculo ativo libera o caminho e espera
// validação para somar XP. Testar agora altera somente a entrada da skill testada.
import { ASSIST_BANDS, ASSIST_MAX_BANDS, assistLabel, cleanAssist } from '../training/assist.js'
import { daysBetween, monthKey, shiftMonth } from '../training/dates.js'

// Mesmos tetos de firestore.rules: 20 tentativas por skill, 150 skills no mapa, valor até 3600, séries até 20.
export const LIMITS = { attempts: 20, skills: 150, note: 140, value: { hold: 3600, reps: 1000 }, sets: 20 }

// XP por nível de dificuldade (tier 1 a 10): cresce mais rápido no alto, onde cada skill leva meses.
export const XP_BY_TIER = [0, 10, 20, 35, 50, 75, 100, 150, 200, 300, 400]

export function xpForTier(tier) {
  return XP_BY_TIER[tier] ?? 0
}

// Nível da pessoa: o nível L começa em 25 × L × (L − 1) XP (50, 150, 300, 500...). Os primeiros chegam rápido.
const LEVEL_STEP = 25

export function levelStart(level) {
  return LEVEL_STEP * level * (level - 1)
}

export function levelInfo(xp) {
  const total = Math.max(0, Math.floor(xp ?? 0))
  let level = 1
  while (level < 100 && levelStart(level + 1) <= total) level += 1
  const start = levelStart(level)
  const next = levelStart(level + 1)
  return { level, xp: total, start, next, inLevel: total - start, needed: next - start, ratio: (total - start) / (next - start) }
}

// ---------- critério ----------

export const unitOf = (skill) => (skill?.kind === 'hold' ? 's' : 'reps')

function validBands(assist) {
  return assist == null || (Array.isArray(assist) && assist.length <= ASSIST_MAX_BANDS
    && assist.every((key) => ASSIST_BANDS.some((band) => band.key === key)))
}

export function matchesAssist(skill, assist) {
  if (!validBands(assist)) return false
  const bands = cleanAssist(assist)
  const required = skill?.target?.assist
  if (required === 'optional') return true
  if (required === 'any') return Boolean(bands)
  return required ? bands?.length === 1 && bands[0] === required : !bands
}

// O quanto a tentativa chega perto do critério (0 a 1): valor e séries, cada um no máximo 1.
// 3 × 8 s contra 3 × 10 s = 0,8; 1 × 10 s contra 3 × 10 s = 0,33.
export function attemptScore(skill, attempt) {
  const target = skill?.target
  if (!target || !attempt || !matchesAssist(skill, attempt.assist)) return 0
  const value = Math.min(1, Math.max(0, attempt.value) / target.value)
  const sets = Math.min(1, Math.max(0, attempt.sets ?? 1) / target.sets)
  return value * sets
}

export function meetsCriterion(skill, attempt) {
  return attemptScore(skill, attempt) === 1 && (skill.techCheck ?? []).every((_, index) => attempt.checked?.includes(index))
}

// A contagem e cada confirmação são partes do critério. A marca sozinha não mostra 100% na tela.
export function criterionScore(skill, attempt) {
  const count = attemptScore(skill, attempt)
  if (!skill.techCheck) return count
  const checked = count === 1 ? skill.techCheck.filter((_, index) => attempt.checked?.includes(index)).length : 0
  return (count + checked) / (1 + skill.techCheck.length)
}

// A melhor entre as tentativas: maior nota; no empate, a de valor maior e, depois, a mais recente.
function better(skill, a, b) {
  if (!b) return a
  if (!a) return b
  const diff = attemptScore(skill, a) - attemptScore(skill, b)
  if (Math.abs(diff) > 1e-9) return diff > 0 ? a : b
  if (skill.techCheck && attemptScore(skill, a) === 1) {
    const checks = (a.checked?.length ?? 0) - (b.checked?.length ?? 0)
    if (checks) return checks > 0 ? a : b
  }
  if (a.value * (a.sets ?? 1) !== b.value * (b.sets ?? 1)) return a.value * (a.sets ?? 1) > b.value * (b.sets ?? 1) ? a : b
  return a.date >= b.date ? a : b
}

export function bestAttempt(skill, attempts) {
  return (attempts ?? []).reduce((best, item) => item && matchesAssist(skill, item.assist) ? better(skill, item, best) : best, null)
}

export function toBest(skill, attempt) {
  if (!attempt) return null
  const { value, sets = 1, date, assist, checked } = attempt
  return { value, sets, unit: unitOf(skill), date, ...(assist?.length ? { assist } : {}), ...(checked?.length ? { checked } : {}) }
}

// O quanto a skill já chegou perto do critério (0 a 1): a melhor marca guardada ou, sem ela, a melhor tentativa.
export function entryScore(skill, entry) {
  if (!entry) return 0
  if (skill.techCheck && isAchieved(entry)) return 1
  return criterionScore(skill, entry.best ?? bestAttempt(skill, entry.attempts))
}

// Critério batido por alguma tentativa guardada ou pela melhor marca (que pode ser mais antiga que as 20).
export function criterionMet(skill, entry) {
  if (!entry) return false
  return meetsCriterion(skill, entry.best) || (entry.attempts ?? []).some((attempt) => meetsCriterion(skill, attempt))
}

// ---------- tentativas e conquista ----------

const cleanText = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

function clampInt(value, min, max) {
  const number = Math.round(Number(value))
  if (!Number.isFinite(number)) return null
  return Math.min(max, Math.max(min, number))
}

// Tentativa pronta para gravar: inteiros nas faixas das regras, observação curta (sem chave vazia).
export function sanitizeAttempt(skill, attempt) {
  const max = skill?.kind === 'hold' ? LIMITS.value.hold : LIMITS.value.reps
  const clean = {
    date: attempt.date,
    value: clampInt(attempt.value, 1, max) ?? 1,
    sets: clampInt(attempt.sets, 1, LIMITS.sets) ?? 1,
  }
  const note = cleanText(attempt.note, LIMITS.note)
  if (note) clean.note = note
  if (!validBands(attempt.assist)) throw new Error('Escolha as faixas de elástico usadas na tentativa.')
  const assist = cleanAssist(attempt.assist)
  if (assist) clean.assist = assist
  if (skill.techCheck && Array.isArray(attempt.checked) && attemptScore(skill, clean) === 1) {
    const checked = skill.techCheck.map((_, index) => index).filter((index) => attempt.checked.includes(index))
    if (checked.length) clean.checked = checked
  }
  return clean
}

// Entrada pronta para gravar (só as chaves que as regras aceitam). `validatedBy` nunca sai daqui: quem grava a
// validação é o personal, e a gravação do dono não toca nela (merge só nos campos dele).
export function sanitizeEntry(skill, entry) {
  const attempts = (entry.attempts ?? []).slice(-LIMITS.attempts).map((attempt) => sanitizeAttempt(skill, attempt))
  const best = entry.best && matchesAssist(skill, entry.best.assist) ? sanitizeAttempt(skill, entry.best) : null
  const clean = {
    status: ['conquistada', 'aguardando_tecnica'].includes(entry.status) ? entry.status : 'em_progresso',
    best: best ? toBest(skill, best) : null,
    attempts,
  }
  if (clean.status !== 'em_progresso') clean.achievedAt = entry.achievedAt
  return clean
}

export function emptyEntry() {
  return { status: 'em_progresso', best: null, attempts: [] }
}

// Nova tentativa: entra no fim (as 20 mais recentes por data ficam) e a melhor marca sobe se for o caso.
// Testar agora e a confirmação técnica podem conquistar neste mesmo registro.
export function addAttempt(skill, entry, input, { testNow = false, today = input.date } = {}) {
  const attempt = sanitizeAttempt(skill, input)
  const base = entry ?? emptyEntry()
  const attempts = [...(base.attempts ?? []), attempt]
    .map((item, index) => ({ item, index }))
    .sort((a, b) => (a.item.date === b.item.date ? a.index - b.index : a.item.date < b.item.date ? -1 : 1))
    .map(({ item }) => item)
    .slice(-LIMITS.attempts)
  const best = bestAttempt(skill, [base.best ?? bestAttempt(skill, base.attempts), attempt])
  const next = { ...base, attempts, best: toBest(skill, best) }
  if (isAchieved(base)) {
    if (!skill.techCheck) return next
    // Preserva a marca assinada pelo personal ou conquistada antes do checklist até haver outra completa.
    return meetsCriterion(skill, best) ? { ...next, status: 'conquistada' } : { ...next, best: base.best }
  }
  if ((testNow || skill.techCheck) && meetsCriterion(skill, attempt)) return conquer(next, today)
  if (skill.techCheck && attemptScore(skill, best) === 1 && !meetsCriterion(skill, best)) {
    return { ...next, status: 'aguardando_tecnica', achievedAt: base.achievedAt ?? today }
  }
  return next
}

export const sameAttempt = (a, b) => Boolean(a && b) && a.date === b.date && a.value === b.value && (a.sets ?? 1) === (b.sets ?? 1)
  && assistLabel(a.assist) === assistLabel(b.assist) && (a.checked ?? []).join() === (b.checked ?? []).join()

// Reconfere a marca vista na tela: uma tentativa apagada ou trocada não recebe a confirmação de outra.
export function confirmTechnique(skill, entry, candidate, checked, today) {
  if (!skill.techCheck || isAchieved(entry) || !sameAttempt(entry?.best, candidate) || attemptScore(skill, candidate) !== 1) return entry
  const confirmed = sanitizeAttempt(skill, { ...candidate, checked })
  const index = entry.attempts.findLastIndex((item) => sameAttempt(item, candidate))
  const attempts = entry.attempts.map((item, i) => i === index ? sanitizeAttempt(skill, { ...item, checked }) : item)
  const next = { ...entry, attempts, best: toBest(skill, confirmed) }
  return meetsCriterion(skill, confirmed) ? conquer(next, today) : { ...next, status: 'aguardando_tecnica', achievedAt: entry.achievedAt ?? today }
}

// Apagar uma tentativa (valor digitado errado). Sem nenhuma e sem conquista, a entrada some (null).
export function removeAttempt(skill, entry, index) {
  const removed = entry.attempts[index]
  const attempts = entry.attempts.filter((_, i) => i !== index)
  const stillThere = attempts.some((attempt) => sameAttempt(attempt, entry.best))
  const best = sameAttempt(removed, entry.best) && !stillThere ? toBest(skill, bestAttempt(skill, attempts)) : entry.best
  if (skill.techCheck && sameAttempt(removed, entry.best) && !stillThere) {
    if (entry.validatedBy) return { ...entry, attempts }
    if (!attempts.length) return null
    const next = unconquer({ ...entry, attempts, best })
    if (attemptScore(skill, best) < 1) return next
    if (!meetsCriterion(skill, best)) return { ...next, status: 'aguardando_tecnica', achievedAt: best.date }
  }
  if (!attempts.length && !isAchieved(entry)) return null
  return { ...entry, attempts, best }
}

export function conquer(entry, date) {
  return { ...(entry ?? emptyEntry()), status: 'conquistada', achievedAt: date }
}

// Desfazer a conquista: volta a em progresso e a validação (se houver) sai junto.
export function unconquer(entry) {
  const next = { ...entry, status: 'em_progresso' }
  delete next.achievedAt
  delete next.validatedBy
  return next
}

// ---------- estados ----------

export const isAchieved = (entry) => entry?.status === 'conquistada' || (entry?.status === 'aguardando_tecnica' && Boolean(entry.validatedBy))

// Conquistada a partir do dia em que a pessoa passou a ter personal (vínculo ativo) e ainda sem validação.
// O que ela conquistou antes, sozinha, continua valendo.
export function needsValidation(entry, coachSince) {
  return Boolean(isAchieved(entry) && !entry.validatedBy && coachSince && entry.achievedAt >= coachSince)
}

export function skillState(skill, progress, { coachSince = null } = {}) {
  const skills = progress?.skills ?? {}
  const entry = skills[skill.id]
  if (isAchieved(entry)) return needsValidation(entry, coachSince) ? 'aguardando' : 'conquistada'
  if (entry?.status === 'em_progresso' || entry?.status === 'aguardando_tecnica') return 'em_progresso'
  return skill.prereqs.every((id) => isAchieved(skills[id])) ? 'disponivel' : 'bloqueada'
}

export function deriveStates(catalog, progress, context = {}) {
  return new Map(catalog.skills.map((skill) => [skill.id, skillState(skill, progress, context)]))
}

export const isOpen = (state) => state === 'disponivel' || state === 'em_progresso'
export const isDone = (state) => state === 'conquistada' || state === 'aguardando'

// Pré-requisitos que ainda faltam (para "precisa de Barra" na skill bloqueada).
export function missingPrereqs(catalog, skill, progress) {
  return skill.prereqs.filter((id) => !isAchieved(progress?.skills?.[id])).map((id) => catalog.byId.get(id)).filter(Boolean)
}

// Resumo do mapa: XP que conta (conquistadas), XP que espera o personal, nível e contagens.
export function progressSummary(catalog, states) {
  let xp = 0
  let pendingXp = 0
  let conquered = 0
  let pending = 0
  for (const skill of catalog.skills) {
    const state = states.get(skill.id)
    if (state === 'conquistada') {
      xp += skill.xp
      conquered += 1
    } else if (state === 'aguardando') {
      pendingXp += skill.xp
      pending += 1
    }
  }
  return { ...levelInfo(xp), pendingXp, conquered, pending, total: catalog.skills.length }
}

// O que vai gravado no documento (xp e nível): o mesmo resumo que a tela calcula.
export function storedSummary(catalog, progress, context) {
  const { xp, level } = progressSummary(catalog, deriveStates(catalog, progress, context))
  return { xp, level }
}

// Próxima skill recomendada: a disponível (ou em progresso) de menor tier na trilha mais avançada (a que tem mais
// XP conquistado, contando as que esperam validação). Trilha sem nada aberto passa a vez para a seguinte; no empate,
// a ordem das trilhas. Mesmo tier: a que já está em progresso, depois a ordem do catálogo.
// `start` (opcional) = degraus de início do teste de 1 minuto por trilha: se o da trilha escolhida estiver
// mais adiante que o aberto mais baixo e ainda não foi feito, ele é o próximo (sem virar conquista).
export function recommendNext(catalog, states, start = null) {
  const trackXp = new Map(catalog.tracks.map((track) => [track.id, 0]))
  for (const skill of catalog.skills) if (isDone(states.get(skill.id))) trackXp.set(skill.track, (trackXp.get(skill.track) ?? 0) + skill.xp)
  const tracks = [...catalog.tracks].sort((a, b) => trackXp.get(b.id) - trackXp.get(a.id) || a.order - b.order)
  for (const track of tracks) {
    const open = (catalog.byTrack.get(track.id) ?? []).filter((skill) => isOpen(states.get(skill.id)))
    if (!open.length) continue
    const best = open.reduce((best, skill) => {
      if (skill.tier !== best.tier) return skill.tier < best.tier ? skill : best
      const started = states.get(skill.id) === 'em_progresso'
      const bestStarted = states.get(best.id) === 'em_progresso'
      return started && !bestStarted ? skill : best
    })
    const tested = start?.[track.id] ? catalog.byId.get(start[track.id]) : null
    if (tested && tested.track === track.id && !isDone(states.get(tested.id)) && tested.tier > best.tier) return tested
    return best
  }
  return null
}

// Skills que passam de bloqueadas a abertas quando `skillId` é conquistada (o "desbloqueou" da animação).
export function unlocksOf(catalog, skillId, progress) {
  const after = { skills: { ...(progress?.skills ?? {}), [skillId]: conquer(progress?.skills?.[skillId], '0000-00-00') } }
  return (catalog.children.get(skillId) ?? [])
    .map((id) => catalog.byId.get(id))
    .filter((skill) => skill && skillState(skill, progress) === 'bloqueada' && skillState(skill, after) === 'disponivel')
}

// ---------- personal ----------

// Skills do aluno esperando validação, da conquista mais recente para a mais antiga.
export function pendingValidations(catalog, progress, coachSince) {
  return Object.entries(progress?.skills ?? {})
    .filter(([id, entry]) => catalog.byId.has(id) && (needsValidation(entry, coachSince)
      || (coachSince && entry.status === 'aguardando_tecnica' && !entry.validatedBy)))
    .map(([id, entry]) => ({ skill: catalog.byId.get(id), entry }))
    .sort((a, b) => (a.entry.achievedAt === b.entry.achievedAt ? a.skill.tier - b.skill.tier : a.entry.achievedAt < b.entry.achievedAt ? 1 : -1))
}

// ---------- treino ----------

// Uma tentativa por combinação da última sessão do exercício. Nas N séries da meta, vale o menor valor
// entre as N melhores daquela faixa. Uma série de aquecimento ou ainda por fazer não entra na contagem.
export function trainingAttempts(skill, session) {
  const groups = new Map()
  for (const set of session?.sets ?? []) {
    const value = skill.kind === 'hold' ? set.durationSec : set.reps
    if (set.type === 'warmup' || set.done === false || !(value > 0) || !validBands(set.assist)) continue
    const assist = cleanAssist(set.assist)
    const key = (assist ?? []).join(',')
    if (!groups.has(key)) groups.set(key, { assist, values: [] })
    groups.get(key).values.push(value)
  }
  return Array.from(groups.values(), ({ assist, values }) => {
    values.sort((a, b) => b - a)
    const sets = Math.min(values.length, skill.target.sets)
    return { date: session.date, value: values[sets - 1], sets, ...(assist ? { assist } : {}) }
  })
}

// Exercício do catálogo -> a skill em progresso que ele treina (a de menor tier, se forem várias): o selo
// "rumo ao Front lever" na sessão.
export function progressionTargets(catalog, states) {
  const targets = new Map()
  const inProgress = catalog.skills.filter((skill) => states.get(skill.id) === 'em_progresso').sort((a, b) => a.tier - b.tier)
  for (const skill of inProgress) {
    for (const step of skill.progressions) if (step.exercise && !targets.has(step.exercise)) targets.set(step.exercise, skill)
  }
  return targets
}

// ---------- evolução ----------

// Conquistas que contam (validadas ou sem personal), na ordem: { date, skill, xp }.
export function conquestTimeline(catalog, progress, states) {
  return Object.entries(progress?.skills ?? {})
    .filter(([id]) => states.get(id) === 'conquistada')
    .map(([id, entry]) => ({ date: entry.achievedAt, skill: catalog.byId.get(id), xp: catalog.byId.get(id).xp }))
    .sort((a, b) => (a.date === b.date ? a.skill.tier - b.skill.tier : a.date < b.date ? -1 : 1))
}

// Conquistas por mês nos últimos `months` meses até hoje: [{ month, count, xp }].
export function conquestsByMonth(timeline, today, months = 6) {
  const last = monthKey(today)
  const keys = Array.from({ length: months }, (_, index) => shiftMonth(last, index - months + 1))
  return keys.map((month) => {
    const items = timeline.filter((item) => monthKey(item.date) === month)
    return { month, count: items.length, xp: items.reduce((sum, item) => sum + item.xp, 0) }
  })
}

// XP acumulado a cada dia com conquista: [{ date, value }].
export function xpSeries(timeline) {
  const points = []
  let total = 0
  for (const item of timeline) {
    total += item.xp
    if (points.at(-1)?.date === item.date) points.at(-1).value = total
    else points.push({ date: item.date, value: total })
  }
  return points
}

// A conquista mais recente dos últimos `days` dias (conta também a que espera validação): o card do Hoje.
export function recentConquest(catalog, progress, states, today, days = 7) {
  let recent = null
  for (const [id, entry] of Object.entries(progress?.skills ?? {})) {
    const state = states.get(id)
    if (!isDone(state) || !entry.achievedAt || !catalog.byId.has(id)) continue
    if (daysBetween(entry.achievedAt, today) > days) continue
    if (!recent || entry.achievedAt > recent.entry.achievedAt) recent = { skill: catalog.byId.get(id), entry, state }
  }
  return recent
}

// ---------- texto ----------

// "3 × 10 s", "30 s", "45 s de cada lado", "3 × 10", "5 reps", "5 de cada lado".
export function formatTarget(skill, target = skill?.target) {
  if (!target) return ''
  const side = target.perSide ? ' de cada lado' : ''
  if (skill.kind === 'hold') return target.sets > 1 ? `${target.sets} × ${target.value} s${side}` : `${target.value} s${side}`
  if (target.sets > 1) return `${target.sets} × ${target.value}${side}`
  if (target.perSide) return `${target.value}${side}`
  return `${target.value} ${target.value === 1 ? 'rep' : 'reps'}`
}

// O critério sem a meta repetida no começo (a tela já mostra "3 × 10 s" em número grande):
// "3 × 10 s segurados limpos, pés fora do chão" -> "Segurados limpos, pés fora do chão".
export function criterionDetail(skill) {
  const target = formatTarget(skill)
  const text = skill.criterion ?? ''
  if (!text.startsWith(target)) return text
  const rest = text.slice(target.length).replace(/^[\s,.:;]+/, '')
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : ''
}

// "3 × 8 s", "1 × 6 reps" (uma tentativa ou a melhor marca).
export function formatAttempt(skill, attempt) {
  if (!attempt) return ''
  const sets = attempt.sets ?? 1
  const value = formatTarget(skill, { sets, value: attempt.value })
  const band = assistLabel(attempt.assist)
  return band ? `${value} · elástico ${band}` : value
}
