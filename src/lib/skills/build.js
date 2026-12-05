// Monta e confere o catálogo de skills a partir das fontes (content/skills/*.yaml, uma trilha por arquivo, já
// lidas como objetos). Puro: roda no scripts/build-skills.mjs e nos testes, sem arquivo nem rede.
// Cada problema vira uma frase em PT-BR com o arquivo e a skill: o João edita o YAML e roda de novo.
import { MUSCLES } from '../catalog/muscles.js'
import { ASSIST_BANDS } from '../training/assist.js'
import { XP_BY_TIER } from './model.js'

// Pictogramas desenhados no app (src/features/skills/Pictogram.jsx), um por trilha.
export const TRACK_ICONS = ['base', 'equilibrio', 'core', 'puxada', 'planche', 'front-lever', 'back-lever', 'bandeira', 'pernas']

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
const TONE = /^(\d{1,3}) (\d{1,3})% (\d{1,3})%$/
const MUSCLE_SET = new Set(MUSCLES)

// Tons da família do ouro (matiz 30 a 52): nada de laranja nem teal.
const TONE_HUE = [30, 52]

const TRACK_KEYS = ['id', 'name', 'short', 'description', 'order', 'icon', 'tone']
const SKILL_KEYS = ['id', 'name', 'namePt', 'tier', 'prereqs', 'kind', 'target', 'criterion', 'cues', 'commonErrors', 'progressions', 'muscles', 'xp', 'review', 'reviewNote']
const REQUIRED_SKILL_KEYS = ['id', 'name', 'tier', 'prereqs', 'kind', 'target', 'criterion', 'cues', 'commonErrors', 'progressions', 'muscles']

const isText = (value, min, max) => typeof value === 'string' && value.trim().length >= min && value.length <= max
const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max

function checkTrack(track, file, problems) {
  const at = `${file}: trilha`
  if (!track || typeof track !== 'object') {
    problems.push(`${at}: falta o bloco "track"`)
    return false
  }
  for (const key of Object.keys(track)) if (!TRACK_KEYS.includes(key)) problems.push(`${at}: campo desconhecido "${key}"`)
  if (!isText(track.id, 1, 32) || !ID.test(track.id)) problems.push(`${at}: id inválido (${track.id})`)
  if (!isText(track.name, 1, 40)) problems.push(`${at} ${track.id}: nome vazio ou longo (até 40)`)
  if (!isText(track.short, 1, 14)) problems.push(`${at} ${track.id}: nome curto vazio ou longo (até 14, é o da pílula)`)
  if (!isText(track.description, 1, 140)) problems.push(`${at} ${track.id}: descrição vazia ou longa (até 140)`)
  if (!isInt(track.order, 1, 99)) problems.push(`${at} ${track.id}: ordem precisa ser um número inteiro`)
  if (!TRACK_ICONS.includes(track.icon)) problems.push(`${at} ${track.id}: ícone "${track.icon}" não existe (${TRACK_ICONS.join(', ')})`)
  const tone = TONE.exec(track.tone ?? '')
  if (!tone || Number(tone[1]) < TONE_HUE[0] || Number(tone[1]) > TONE_HUE[1]) {
    problems.push(`${at} ${track.id}: tom "${track.tone}" fora da família do ouro (HSL "matiz saturação% luz%", matiz de ${TONE_HUE[0]} a ${TONE_HUE[1]})`)
  }
  return true
}

function checkTarget(skill, at, problems) {
  const target = skill.target
  if (!target || typeof target !== 'object') {
    problems.push(`${at}: falta a meta (target: { sets, value })`)
    return
  }
  for (const key of Object.keys(target)) if (!['sets', 'value', 'perSide', 'assist'].includes(key)) problems.push(`${at}: meta com campo desconhecido "${key}"`)
  if ('assist' in target && !['any', 'optional', ...ASSIST_BANDS.map((band) => band.key)].includes(target.assist)) {
    problems.push(`${at}: assist precisa ser uma faixa conhecida, any (com elástico) ou optional (com ou sem)`)
  }
  if (!isInt(target.sets, 1, 10)) problems.push(`${at}: séries da meta de 1 a 10`)
  const max = skill.kind === 'hold' ? 600 : 100
  if (!isInt(target.value, 1, max)) problems.push(`${at}: valor da meta de 1 a ${max} (${skill.kind === 'hold' ? 'segundos' : 'repetições'})`)
  if (target.perSide != null && typeof target.perSide !== 'boolean') problems.push(`${at}: perSide é true ou false`)
}

function checkList(list, at, label, [min, max], textMax, problems) {
  if (!Array.isArray(list) || list.length < min || list.length > max) {
    problems.push(`${at}: ${label} precisa de ${min} a ${max} itens`)
    return
  }
  for (const item of list) if (!isText(item, 3, textMax)) problems.push(`${at}: ${label} com item vazio ou longo (até ${textMax}): "${item}"`)
}

function checkSkill(skill, file, exerciseIds, problems) {
  const at = `${file}: ${skill?.id ?? '(sem id)'}`
  for (const key of REQUIRED_SKILL_KEYS) if (skill?.[key] == null) problems.push(`${at}: falta "${key}"`)
  if (!skill || typeof skill !== 'object') return
  for (const key of Object.keys(skill)) if (!SKILL_KEYS.includes(key)) problems.push(`${at}: campo desconhecido "${key}"`)
  if (!isText(skill.id, 1, 48) || !ID.test(skill.id)) problems.push(`${at}: id inválido (letras minúsculas, números e hífen)`)
  if (!isText(skill.name, 1, 40)) problems.push(`${at}: nome vazio ou longo (até 40)`)
  if (skill.namePt != null && !isText(skill.namePt, 1, 48)) problems.push(`${at}: nome em português vazio ou longo (até 48)`)
  if (!isInt(skill.tier, 1, 10)) problems.push(`${at}: tier é um número de 1 a 10`)
  if (!['hold', 'reps'].includes(skill.kind)) problems.push(`${at}: kind é "hold" (segurar) ou "reps" (repetições)`)
  checkTarget(skill, at, problems)
  if (!isText(skill.criterion, 4, 90)) problems.push(`${at}: critério vazio ou longo (até 90)`)
  checkList(skill.cues, at, 'dicas (cues)', [3, 5], 140, problems)
  checkList(skill.commonErrors, at, 'erros comuns (commonErrors)', [2, 3], 140, problems)
  if (!Array.isArray(skill.prereqs)) problems.push(`${at}: prereqs é uma lista (pode ser vazia)`)
  else if (new Set(skill.prereqs).size !== skill.prereqs.length) problems.push(`${at}: pré-requisito repetido`)
  if (!Array.isArray(skill.progressions) || skill.progressions.length < 1 || skill.progressions.length > 6) {
    problems.push(`${at}: progressões precisam de 1 a 6 itens`)
  } else {
    for (const step of skill.progressions) {
      const keys = Object.keys(step ?? {})
      if (keys.length !== 1 || !['exercise', 'text'].includes(keys[0])) problems.push(`${at}: progressão é { exercise: id } ou { text: "..." }`)
      else if (step.exercise != null && !exerciseIds.has(step.exercise)) problems.push(`${at}: exercício "${step.exercise}" não existe no catálogo de exercícios`)
      else if (step.text != null && !isText(step.text, 3, 90)) problems.push(`${at}: progressão em texto vazia ou longa (até 90)`)
    }
  }
  const muscles = skill.muscles ?? {}
  const primary = muscles.primary ?? []
  const secondary = muscles.secondary ?? []
  for (const key of Object.keys(muscles)) if (!['primary', 'secondary'].includes(key)) problems.push(`${at}: músculos com campo desconhecido "${key}"`)
  if (!Array.isArray(primary) || primary.length < 1 || primary.length > 4) problems.push(`${at}: músculo principal: de 1 a 4`)
  if (!Array.isArray(secondary) || secondary.length > 5) problems.push(`${at}: músculos secundários: até 5`)
  for (const muscle of [...primary, ...secondary]) if (!MUSCLE_SET.has(muscle)) problems.push(`${at}: músculo "${muscle}" não existe no mapa muscular`)
  if (primary.some((muscle) => secondary.includes(muscle))) problems.push(`${at}: músculo principal repetido nos secundários`)
  if (skill.xp != null && skill.xp !== XP_BY_TIER[skill.tier]) problems.push(`${at}: XP ${skill.xp} não bate com o tier ${skill.tier} (${XP_BY_TIER[skill.tier]}); apague o xp e o build calcula`)
  if (skill.review != null && typeof skill.review !== 'boolean') problems.push(`${at}: review é true ou false`)
  if (skill.review && !isText(skill.reviewNote, 3, 200)) problems.push(`${at}: review: true pede a reviewNote (o que revisar)`)
  if (!skill.review && skill.reviewNote != null) problems.push(`${at}: reviewNote sem review: true`)
}

// Ciclo nos pré-requisitos: a lista de ids do primeiro ciclo encontrado, ou null.
export function findCycle(skills) {
  const byId = new Map(skills.map((skill) => [skill.id, skill]))
  const state = new Map() // 1 = visitando, 2 = pronto
  const path = []
  function visit(id) {
    if (state.get(id) === 2) return null
    if (state.get(id) === 1) return [...path.slice(path.indexOf(id)), id]
    state.set(id, 1)
    path.push(id)
    for (const next of byId.get(id)?.prereqs ?? []) {
      if (!byId.has(next)) continue
      const cycle = visit(next)
      if (cycle) return cycle
    }
    path.pop()
    state.set(id, 2)
    return null
  }
  for (const skill of skills) {
    const cycle = visit(skill.id)
    if (cycle) return cycle
  }
  return null
}

// sources: [{ file, track, skills }]; exerciseIds: Set dos ids do catálogo de exercícios.
// Devolve { catalog, problems }: com problema, o catálogo não deve ser gravado.
export function buildSkillsCatalog(sources, exerciseIds) {
  const problems = []
  const tracks = []
  const skills = []
  for (const source of sources) {
    if (!checkTrack(source.track, source.file, problems)) continue
    tracks.push(source.track)
    if (!Array.isArray(source.skills) || !source.skills.length) {
      problems.push(`${source.file}: a trilha não tem skills`)
      continue
    }
    for (const skill of source.skills) {
      checkSkill(skill, source.file, exerciseIds, problems)
      if (skill && typeof skill === 'object') skills.push({ ...skill, track: source.track.id, file: source.file })
    }
  }

  const trackIds = tracks.map((track) => track.id)
  for (const id of new Set(trackIds.filter((id, index) => trackIds.indexOf(id) !== index))) problems.push(`trilha repetida: ${id}`)
  const orders = tracks.map((track) => track.order)
  if (new Set(orders).size !== orders.length) problems.push('duas trilhas com a mesma ordem')
  const ids = skills.map((skill) => skill.id)
  for (const id of new Set(ids.filter((id, index) => ids.indexOf(id) !== index))) problems.push(`skill repetida: ${id}`)

  const byId = new Map(skills.map((skill) => [skill.id, skill]))
  for (const skill of skills) {
    for (const prereq of skill.prereqs ?? []) {
      const required = byId.get(prereq)
      if (prereq === skill.id) problems.push(`${skill.file}: ${skill.id}: é pré-requisito dela mesma`)
      else if (!required) problems.push(`${skill.file}: ${skill.id}: pré-requisito "${prereq}" não existe`)
      else if (required.tier > skill.tier) problems.push(`${skill.file}: ${skill.id}: pré-requisito "${prereq}" (tier ${required.tier}) é mais difícil que ela (tier ${skill.tier})`)
    }
  }
  const cycle = findCycle(skills)
  if (cycle) problems.push(`ciclo nos pré-requisitos: ${cycle.join(' → ')}`)

  // Toda trilha começa em algo alcançável cedo: uma skill de entrada (sem pré-requisito na própria trilha) de
  // tier até 4, e o catálogo tem por onde começar do zero (skill sem pré-requisito nenhum).
  if (skills.length && !skills.some((skill) => (skill.prereqs ?? []).length === 0)) problems.push('nenhuma skill começa do zero (todas têm pré-requisito)')
  for (const track of tracks) {
    const own = skills.filter((skill) => skill.track === track.id)
    const entries = own.filter((skill) => !(skill.prereqs ?? []).some((id) => byId.get(id)?.track === track.id))
    if (own.length && !entries.some((skill) => skill.tier <= 4)) problems.push(`trilha ${track.id}: nenhuma skill de entrada até o tier 4`)
  }

  const sortedTracks = [...tracks].sort((a, b) => a.order - b.order)
  const out = []
  for (const track of sortedTracks) {
    for (const skill of skills.filter((item) => item.track === track.id)) {
      const clean = {
        id: skill.id,
        name: skill.name,
        ...(skill.namePt ? { namePt: skill.namePt } : {}),
        track: track.id,
        tier: skill.tier,
        prereqs: skill.prereqs ?? [],
        kind: skill.kind,
        target: {
          sets: skill.target?.sets, value: skill.target?.value,
          ...(skill.target?.perSide ? { perSide: true } : {}),
          ...(skill.target?.assist ? { assist: skill.target.assist } : {}),
        },
        criterion: skill.criterion,
        cues: skill.cues,
        commonErrors: skill.commonErrors,
        progressions: skill.progressions,
        muscles: { primary: skill.muscles?.primary ?? [], secondary: skill.muscles?.secondary ?? [] },
        xp: XP_BY_TIER[skill.tier] ?? 0,
        ...(skill.review ? { review: true, reviewNote: skill.reviewNote } : {}),
      }
      out.push(clean)
    }
  }
  const catalog = { version: 1, count: out.length, tracks: sortedTracks.map((track) => Object.fromEntries(TRACK_KEYS.map((key) => [key, track[key]]))), skills: out }
  return { catalog, problems }
}
