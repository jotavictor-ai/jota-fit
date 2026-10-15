// Árvore de skills da calistenia (sem Firebase), testada em model.test.js.
// O catálogo é estático (public/catalog/skills.v1.json, gerado de content/skills/*.yaml). O progresso da pessoa
// fica num documento só: users/{uid}/skills/progress = { skills: { skillId: entrada }, xp, level, lastSkill }.
// Entrada = { status: 'em_progresso' | 'conquistada', best, attempts (até 20), achievedAt?, validatedBy? }.
// Tentativa = { date: 'YYYY-MM-DD', value (segundos ou repetições por série), sets, note? }.
//
// Estados que a tela mostra (derivados, nunca gravados):
// - bloqueada: falta conquistar um pré-requisito;
// - disponivel: pré-requisitos conquistados, nenhuma tentativa ainda;
// - em_progresso: já tem tentativa (vale mesmo bloqueada: quem já treina registra o que consegue);
// - aguardando: conquistada depois de ter personal, e ele ainda não validou (desbloqueia o caminho, o XP espera);
// - conquistada: critério batido (sem personal, a própria pessoa marca, com o critério à vista) ou validada.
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

// O quanto a tentativa chega perto do critério (0 a 1): valor e séries, cada um no máximo 1.
// 3 × 8 s contra 3 × 10 s = 0,8; 1 × 10 s contra 3 × 10 s = 0,33.
export function attemptScore(skill, attempt) {
  const target = skill?.target
  if (!target || !attempt) return 0
  const value = Math.min(1, Math.max(0, attempt.value) / target.value)
  const sets = Math.min(1, Math.max(0, attempt.sets ?? 1) / target.sets)
  return value * sets
}

export function meetsCriterion(skill, attempt) {
  const target = skill?.target
  return Boolean(target && attempt && attempt.value >= target.value && (attempt.sets ?? 1) >= target.sets)
}

// A melhor entre as tentativas: maior nota; no empate, a de valor maior e, depois, a mais recente.
function better(skill, a, b) {
  if (!b) return a
  if (!a) return b
  const diff = attemptScore(skill, a) - attemptScore(skill, b)
  if (Math.abs(diff) > 1e-9) return diff > 0 ? a : b
  if (a.value * (a.sets ?? 1) !== b.value * (b.sets ?? 1)) return a.value * (a.sets ?? 1) > b.value * (b.sets ?? 1) ? a : b
  return a.date >= b.date ? a : b
}

export function bestAttempt(skill, attempts) {
  return (attempts ?? []).reduce((best, attempt) => better(skill, attempt, best), null)
}

// Melhor marca como fica gravada: { value, sets, unit, date }.
export function toBest(skill, attempt) {
  if (!attempt) return null
  return { value: attempt.value, sets: attempt.sets ?? 1, unit: unitOf(skill), date: attempt.date }
}

// O quanto a skill já chegou perto do critério (0 a 1): a melhor marca guardada ou, sem ela, a melhor tentativa.
export function entryScore(skill, entry) {
  if (!entry) return 0
  return attemptScore(skill, entry.best ?? bestAttempt(skill, entry.attempts))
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
  return clean
}

// Entrada pronta para gravar (só as chaves que as regras aceitam). `validatedBy` nunca sai daqui: quem grava a
// validação é o personal, e a gravação do dono não toca nela (merge só nos campos dele).
export function sanitizeEntry(skill, entry) {
  const attempts = (entry.attempts ?? []).slice(-LIMITS.attempts).map((attempt) => sanitizeAttempt(skill, attempt))
  const best = entry.best ? sanitizeAttempt(skill, entry.best) : null
  const clean = {
    status: entry.status === 'conquistada' ? 'conquistada' : 'em_progresso',
    best: best ? toBest(skill, best) : null,
    attempts,
  }
  if (clean.status === 'conquistada') clean.achievedAt = entry.achievedAt
  return clean
}

export function emptyEntry() {
  return { status: 'em_progresso', best: null, attempts: [] }
}

// Nova tentativa: entra no fim (as 20 mais recentes por data ficam) e a melhor marca sobe se for o caso.
// A conquista não muda: registrar depois de conquistar só soma histórico.
export function addAttempt(skill, entry, attempt) {
  const base = entry ?? emptyEntry()
  const attempts = [...(base.attempts ?? []), attempt]
    .map((item, index) => ({ item, index }))
    .sort((a, b) => (a.item.date === b.item.date ? a.index - b.index : a.item.date < b.item.date ? -1 : 1))
    .map(({ item }) => item)
    .slice(-LIMITS.attempts)
  const best = better(skill, attempt, base.best ? { ...base.best } : null)
  return { ...base, attempts, best: toBest(skill, best) }
}

const sameAttempt = (a, b) => Boolean(a && b) && a.date === b.date && a.value === b.value && (a.sets ?? 1) === (b.sets ?? 1)

// Apagar uma tentativa (valor digitado errado). Sem nenhuma e sem conquista, a entrada some (null).
export function removeAttempt(skill, entry, index) {
  const removed = entry.attempts[index]
  const attempts = entry.attempts.filter((_, i) => i !== index)
  const stillThere = attempts.some((attempt) => sameAttempt(attempt, entry.best))
  const best = sameAttempt(removed, entry.best) && !stillThere ? toBest(skill, bestAttempt(skill, attempts)) : entry.best
  if (!attempts.length && entry.status !== 'conquistada') return null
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

export const isAchieved = (entry) => entry?.status === 'conquistada'

// Conquistada a partir do dia em que a pessoa passou a ter personal (vínculo ativo) e ainda sem validação.
// O que ela conquistou antes, sozinha, continua valendo.
export function needsValidation(entry, coachSince) {
  return Boolean(isAchieved(entry) && !entry.validatedBy && coachSince && entry.achievedAt >= coachSince)
}

export function skillState(skill, progress, { coachSince = null } = {}) {
  const skills = progress?.skills ?? {}
  const entry = skills[skill.id]
  if (isAchieved(entry)) return needsValidation(entry, coachSince) ? 'aguardando' : 'conquistada'
  if (entry?.status === 'em_progresso') return 'em_progresso'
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
export function recommendNext(catalog, states) {
  const trackXp = new Map(catalog.tracks.map((track) => [track.id, 0]))
  for (const skill of catalog.skills) if (isDone(states.get(skill.id))) trackXp.set(skill.track, (trackXp.get(skill.track) ?? 0) + skill.xp)
  const tracks = [...catalog.tracks].sort((a, b) => trackXp.get(b.id) - trackXp.get(a.id) || a.order - b.order)
  for (const track of tracks) {
    const open = (catalog.byTrack.get(track.id) ?? []).filter((skill) => isOpen(states.get(skill.id)))
    if (!open.length) continue
    return open.reduce((best, skill) => {
      if (skill.tier !== best.tier) return skill.tier < best.tier ? skill : best
      const started = states.get(skill.id) === 'em_progresso'
      const bestStarted = states.get(best.id) === 'em_progresso'
      return started && !bestStarted ? skill : best
    })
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
    .filter(([id, entry]) => catalog.byId.has(id) && needsValidation(entry, coachSince))
    .map(([id, entry]) => ({ skill: catalog.byId.get(id), entry }))
    .sort((a, b) => (a.entry.achievedAt === b.entry.achievedAt ? a.skill.tier - b.skill.tier : a.entry.achievedAt < b.entry.achievedAt ? 1 : -1))
}

// ---------- treino ----------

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
  if (skill.kind === 'hold') return sets > 1 ? `${sets} × ${attempt.value} s` : `${attempt.value} s`
  return sets > 1 ? `${sets} × ${attempt.value}` : `${attempt.value} ${attempt.value === 1 ? 'rep' : 'reps'}`
}
