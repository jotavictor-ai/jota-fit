// Cálculo puro do teste de 1 minuto (sem DOM, sem React, sem Node).
// Usado pela página pública /calistenia/descubra-seu-degrau/ e pelo app.

export const QUIZ_QUESTIONS = [
  {
    key: 'flexoes',
    trackId: 'empurrar-frente',
    label: 'Quantas flexões seguidas você faz?',
    shortLabel: 'Flexões',
    hint: 'No chão, corpo alinhado, peito perto do chão.',
    unit: 'reps',
    unitLong: 'repetições',
    max: 200,
    step: 1,
    shortcuts: [0, 5, 15, 25],
  },
  {
    key: 'barras',
    trackId: 'puxar-vertical',
    label: 'Quantas barras fixas seguidas você faz?',
    shortLabel: 'Barras fixas',
    hint: 'Partindo de braços esticados, queixo acima da barra, sem impulso.',
    unit: 'reps',
    unitLong: 'repetições',
    max: 100,
    step: 1,
    shortcuts: [0, 1, 5, 10],
  },
  {
    key: 'prancha',
    trackId: 'core',
    label: 'Quanto tempo você segura na prancha?',
    shortLabel: 'Prancha',
    hint: 'Apoio nos antebraços, abdômen firme e quadril alinhado, em segundos.',
    unit: 's',
    unitLong: 'segundos',
    max: 1800,
    step: 5,
    shortcuts: [0, 30, 60, 90],
  },
  {
    key: 'agachamentos',
    trackId: 'agachamento',
    label: 'Quantos agachamentos livres seguidos você faz?',
    shortLabel: 'Agachamentos',
    hint: 'Só com o peso do corpo, descendo com controle até passar da paralela.',
    unit: 'reps',
    unitLong: 'repetições',
    max: 500,
    step: 5,
    shortcuts: [0, 15, 30, 50],
  },
]

export const QUESTION_KEYS = QUIZ_QUESTIONS.map((item) => item.key)
export const PLACEMENT_TRACK_IDS = QUIZ_QUESTIONS.map((item) => item.trackId)
export const ANSWER_LIMITS = Object.fromEntries(QUIZ_QUESTIONS.map((item) => [item.key, item.max]))
export const QUESTION_BY_KEY = Object.fromEntries(QUIZ_QUESTIONS.map((item) => [item.key, item]))

export function parseAnswer(question, raw) {
  const spec = QUESTION_BY_KEY[question]
  if (!spec) return { ok: false, error: 'Pergunta desconhecida.' }
  if (raw === '' || raw === null || raw === undefined) {
    return { ok: false, error: 'Digite um número para continuar (pode ser 0).' }
  }

  let value
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return { ok: false, error: 'Digite um número para continuar (pode ser 0).' }
    if (/^-\d+([.,]\d+)?$/.test(trimmed)) {
      return { ok: false, error: 'Use 0 ou um número positivo.' }
    }
    if (/^\d+[.,]\d+$/.test(trimmed)) {
      return { ok: false, error: 'Use um número inteiro, sem vírgula.' }
    }
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, error: 'Digite apenas números.' }
    }
    value = Number(trimmed)
  } else if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { ok: false, error: 'Digite apenas números.' }
    if (raw < 0) return { ok: false, error: 'Use 0 ou um número positivo.' }
    if (!Number.isInteger(raw)) return { ok: false, error: 'Use um número inteiro, sem vírgula.' }
    value = raw
  } else {
    return { ok: false, error: 'Digite apenas números.' }
  }

  if (!Number.isSafeInteger(value) || value > spec.max) {
    const suffix = spec.unit === 's' ? ' segundos' : ''
    return { ok: false, error: `Número alto demais. Use entre 0 e ${spec.max}${suffix}.` }
  }

  return { ok: true, value }
}

export function validateAnswers(rawAnswers) {
  const input = rawAnswers && typeof rawAnswers === 'object' ? rawAnswers : {}
  const answers = {}
  const errors = {}
  for (const key of QUESTION_KEYS) {
    const parsed = parseAnswer(key, input[key])
    if (parsed.ok) answers[key] = parsed.value
    else errors[key] = parsed.error
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, answers }
}

export function prereqClosure(skillsById, id, byLevel) {
  const seen = new Set()
  const visit = (current) => {
    for (const prereq of skillsById.get(current)?.prereqs ?? []) {
      if (seen.has(prereq)) continue
      seen.add(prereq)
      visit(prereq)
    }
  }
  visit(id)
  return byLevel ? [...seen].sort(byLevel) : [...seen]
}

export function buildPlacementIndex(catalog) {
  if (catalog?.isPlacementIndex) return catalog
  const skills = catalog?.skills ?? []
  const tracks = catalog?.tracks ?? []
  const skillsById = new Map(skills.map((skill) => [skill.id, skill]))
  const order = new Map(skills.map((skill, index) => [skill.id, index]))
  const byLevel = (a, b) => {
    const sa = skillsById.get(a)
    const sb = skillsById.get(b)
    return (sa?.tier ?? 0) - (sb?.tier ?? 0) || (order.get(a) ?? 0) - (order.get(b) ?? 0)
  }
  const trackById = new Map(tracks.map((track) => [track.id, track]))
  const placementTracks = QUIZ_QUESTIONS
    .map((question) => {
      const track = trackById.get(question.trackId) ?? tracks.find((item) => item.placement?.question === question.key)
      return track?.placement ? { question, track } : null
    })
    .filter(Boolean)

  return {
    isPlacementIndex: true,
    skillsById,
    trackById,
    order,
    byLevel,
    placementTracks,
    prereqClosure: (id) => prereqClosure(skillsById, id, byLevel),
  }
}

export function findBandIndex(bands, value) {
  let matched = 0
  for (let i = 0; i < bands.length; i += 1) {
    if (value >= bands[i].min) matched = i
  }
  return matched
}

export function stepDownTrack(stepsDown, trackId, maxIndex) {
  const current = Math.max(0, Math.floor(Number(stepsDown?.[trackId] ?? 0)) || 0)
  const next = Math.min(maxIndex, current + 1)
  return { ...(stepsDown ?? {}), [trackId]: next }
}

export function resetTrackStepDown(stepsDown, trackId) {
  const copy = { ...(stepsDown ?? {}) }
  delete copy[trackId]
  return copy
}

export function calculatePlacement(catalogOrIndex, rawAnswers, { goals = [], goalKey = null, stepsDown = {} } = {}) {
  const checked = validateAnswers(rawAnswers)
  if (!checked.ok) return checked

  const index = buildPlacementIndex(catalogOrIndex)
  const { answers } = checked
  const start = {}
  const doneSet = new Set()
  const tracks = []

  for (const { question, track } of index.placementTracks) {
    const bands = track.placement.bands
    const baseBandIndex = findBandIndex(bands, answers[question.key])
    const rawDown = Math.floor(Number(stepsDown?.[track.id] ?? 0)) || 0
    const down = Math.max(0, Math.min(baseBandIndex, rawDown))
    const bandIndex = baseBandIndex - down
    const startSkillId = bands[bandIndex].start
    const trackDone = index.prereqClosure(startSkillId)

    start[track.id] = startSkillId
    for (const id of trackDone) doneSet.add(id)

    tracks.push({
      trackId: track.id,
      trackName: track.name,
      questionKey: question.key,
      answer: answers[question.key],
      unit: question.unit,
      baseBandIndex,
      bandIndex,
      startSkillId,
      skill: index.skillsById.get(startSkillId) ?? null,
      done: trackDone,
      canStepDown: bandIndex > 0,
      steppedDown: down > 0,
      previousSkillId: bandIndex > 0 ? bands[bandIndex - 1].start : null,
    })
  }

  const done = [...doneSet].sort(index.byLevel)

  let goal = null
  let remaining = []
  let destination = null
  let goalReached = false

  if (goals.length > 0) {
    const resolvedKey = goalKey ?? goals[0].key
    goal = goals.find((item) => item.key === resolvedKey) ?? null
    if (!goal) {
      return { ok: false, errors: { goal: `Meta desconhecida: ${resolvedKey}` } }
    }
    const goalPrereqs = index.prereqClosure(goal.skill)
    const goalPath = goalPrereqs.includes(goal.skill) ? goalPrereqs : [...goalPrereqs, goal.skill]
    remaining = goalPath.filter((id) => !doneSet.has(id))
    const goalSkill = index.skillsById.get(goal.skill)
    goalReached = remaining.length === 0
    destination = remaining[0] ?? start[goalSkill?.track] ?? goal.skill
  }

  return {
    ok: true,
    answers,
    start,
    tracks,
    done,
    goal,
    remaining,
    destination,
    goalReached,
  }
}

// Extrai o subconjunto mínimo do catálogo para embutir no HTML do teste, mantendo a ordem exata das skills.
export function buildQuizPayload(ctx) {
  const goals = ctx.site.goals ?? []
  const neededIds = new Set()
  const placementTracks = []

  for (const track of ctx.tracks) {
    if (!track.placement) continue
    placementTracks.push({
      id: track.id,
      name: track.name,
      short: track.short,
      placement: track.placement,
    })
    for (const band of track.placement.bands) {
      neededIds.add(band.start)
      for (const prereq of ctx.prereqClosure(band.start)) neededIds.add(prereq)
    }
  }

  for (const goal of goals) {
    neededIds.add(goal.skill)
    for (const prereq of ctx.prereqClosure(goal.skill)) neededIds.add(prereq)
  }

  const skills = ctx.catalog.skills
    .filter((skill) => neededIds.has(skill.id))
    .map((skill) => ({
      id: skill.id,
      name: skill.name,
      communityName: skill.communityName ?? null,
      tier: skill.tier,
      track: skill.track,
      prereqs: skill.prereqs,
      criterion: skill.criterion,
      path: ctx.skillPath(skill.id),
      appHref: ctx.appSkillHref(skill.id),
    }))

  return {
    storageKey: ctx.storageKey,
    defaultGoal: ctx.site.goals?.find((item) => item.skill === ctx.site.hub?.goal)?.key ?? goals[0]?.key ?? 'parada-de-mao',
    goals: goals.map((item) => ({ key: item.key, label: item.label, skill: item.skill })),
    tracks: placementTracks,
    skills,
  }
}
