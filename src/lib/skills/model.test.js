import { describe, expect, test } from 'vitest'
import { indexCatalog } from './catalog.js'
import {
  LIMITS,
  addAttempt,
  attemptScore,
  bestAttempt,
  conquer,
  criterionDetail,
  conquestTimeline,
  conquestsByMonth,
  criterionMet,
  deriveStates,
  formatAttempt,
  formatTarget,
  levelInfo,
  meetsCriterion,
  missingPrereqs,
  needsValidation,
  pendingValidations,
  progressSummary,
  progressionTargets,
  recentConquest,
  recommendNext,
  removeAttempt,
  sanitizeAttempt,
  sanitizeEntry,
  skillState,
  storedSummary,
  unconquer,
  unlocksOf,
  xpSeries,
} from './model.js'

// Catálogo pequeno: base (hang, push, pull), equilíbrio (frog, elbow, hs) e planche (lean, tuck).
function sk(id, track, tier, prereqs, overrides = {}) {
  return {
    id,
    name: id,
    track,
    tier,
    prereqs,
    kind: 'hold',
    target: { sets: 3, value: 10 },
    criterion: '3 × 10 s',
    cues: [],
    commonErrors: [],
    progressions: [],
    muscles: { primary: ['abs'], secondary: [] },
    xp: [0, 10, 20, 35, 50, 75, 100, 150, 200, 300, 400][tier],
    ...overrides,
  }
}

const CATALOG = indexCatalog({
  version: 1,
  tracks: [
    { id: 'planche', name: 'Planche', order: 3 },
    { id: 'base', name: 'Base', order: 1 },
    { id: 'equilibrio', name: 'Equilíbrio', order: 2 },
  ],
  skills: [
    sk('hang', 'base', 1, [], { target: { sets: 1, value: 30 } }),
    sk('push', 'base', 1, [], { kind: 'reps', target: { sets: 3, value: 10 } }),
    sk('pull', 'base', 3, ['hang'], { kind: 'reps', target: { sets: 1, value: 5 }, progressions: [{ exercise: 'pull-up' }] }),
    sk('frog', 'equilibrio', 2, ['push'], { progressions: [{ exercise: 'frog-planche' }, { text: 'Com um pé no chão' }] }),
    sk('elbow', 'equilibrio', 3, ['frog']),
    sk('hs', 'equilibrio', 5, ['elbow', 'push']),
    sk('lean', 'planche', 3, ['push'], { target: { sets: 3, value: 15 }, progressions: [{ exercise: 'lean-planche' }] }),
    sk('tuck', 'planche', 5, ['lean', 'frog'], { progressions: [{ exercise: 'tuck-planche-hold-assistida' }, { exercise: 'lean-planche' }] }),
  ],
})

const S = (id) => CATALOG.byId.get(id)
const attempt = (date, value, sets = 3, extra = {}) => ({ date, value, sets, ...extra })
const inProgress = (attempts = [attempt('2026-10-10', 6)]) => ({ status: 'em_progresso', best: null, attempts })
const done = (achievedAt = '2026-10-12', extra = {}) => ({ status: 'conquistada', achievedAt, best: null, attempts: [], ...extra })
const states = (skills, context) => deriveStates(CATALOG, { skills }, context)

describe('estados derivados', () => {
  test('do zero: sem pré-requisito disponível, o resto bloqueado', () => {
    const map = states({})
    expect(map.get('hang')).toBe('disponivel')
    expect(map.get('push')).toBe('disponivel')
    expect(map.get('pull')).toBe('bloqueada')
    expect(map.get('frog')).toBe('bloqueada')
    expect(missingPrereqs(CATALOG, S('tuck'), { skills: { lean: done() } }).map((item) => item.id)).toEqual(['frog'])
  })

  test('em progresso com tentativa; conquistada; pré-requisito conquistado desbloqueia', () => {
    const map = states({ push: done(), frog: inProgress() })
    expect(map.get('push')).toBe('conquistada')
    expect(map.get('frog')).toBe('em_progresso')
    expect(map.get('lean')).toBe('disponivel')
    expect(map.get('elbow')).toBe('bloqueada')
    expect(map.get('hs')).toBe('bloqueada')
  })

  test('tentativa numa skill bloqueada (quem já treina) mostra em progresso, não bloqueada', () => {
    expect(skillState(S('hs'), { skills: { hs: inProgress() } })).toBe('em_progresso')
    expect(skillState(S('hs'), { skills: { hs: done() } })).toBe('conquistada')
  })

  test('com personal: conquista depois do vínculo aguarda validação, a de antes vale; validada vale', () => {
    const coachSince = '2026-10-10'
    expect(needsValidation(done('2026-10-12'), coachSince)).toBe(true)
    expect(needsValidation(done('2026-10-10'), coachSince)).toBe(true)
    expect(needsValidation(done('2026-10-09'), coachSince)).toBe(false)
    expect(needsValidation(done('2026-10-12', { validatedBy: { uid: 'joao', name: 'João', at: 1 } }), coachSince)).toBe(false)
    expect(needsValidation(done('2026-10-12'), null)).toBe(false)
    expect(needsValidation(inProgress(), coachSince)).toBe(false)
    const map = states({ push: done('2026-10-12'), hang: done('2026-10-01') }, { coachSince })
    expect(map.get('push')).toBe('aguardando')
    expect(map.get('hang')).toBe('conquistada')
  })

  test('aguardando validação desbloqueia o caminho (o XP espera o personal)', () => {
    const progress = { skills: { push: done('2026-10-12') } }
    const map = deriveStates(CATALOG, progress, { coachSince: '2026-10-01' })
    expect(map.get('push')).toBe('aguardando')
    expect(map.get('frog')).toBe('disponivel')
    const summary = progressSummary(CATALOG, map)
    expect(summary).toMatchObject({ xp: 0, pendingXp: 10, conquered: 0, pending: 1, total: 8, level: 1 })
  })

  test('validação do personal: a mesma conquista passa a contar o XP', () => {
    const before = { skills: { push: done('2026-10-12'), lean: done('2026-10-13') } }
    const after = { skills: { ...before.skills, lean: { ...before.skills.lean, validatedBy: { uid: 'joao', name: 'João', at: 1 } } } }
    const context = { coachSince: '2026-10-01' }
    expect(progressSummary(CATALOG, deriveStates(CATALOG, before, context))).toMatchObject({ xp: 0, pendingXp: 45 })
    expect(progressSummary(CATALOG, deriveStates(CATALOG, after, context))).toMatchObject({ xp: 35, pendingXp: 10, conquered: 1, pending: 1 })
    expect(storedSummary(CATALOG, after, context)).toEqual({ xp: 35, level: 1 })
    expect(storedSummary(CATALOG, after, {})).toEqual({ xp: 45, level: 1 })
  })
})

describe('critério: segurar (hold) e repetições (reps)', () => {
  test('hold 3 × 10 s: valor e séries no mínimo da meta', () => {
    const frog = S('frog')
    expect(meetsCriterion(frog, attempt('d', 10, 3))).toBe(true)
    expect(meetsCriterion(frog, attempt('d', 12, 4))).toBe(true)
    expect(meetsCriterion(frog, attempt('d', 9, 3))).toBe(false)
    expect(meetsCriterion(frog, attempt('d', 30, 2))).toBe(false)
    expect(attemptScore(frog, attempt('d', 8, 3))).toBeCloseTo(0.8)
    expect(attemptScore(frog, attempt('d', 10, 1))).toBeCloseTo(1 / 3)
    expect(attemptScore(frog, attempt('d', 30, 5))).toBe(1)
  })

  test('reps 1 × 5: cinco repetições numa série batem; quatro não', () => {
    const pull = S('pull')
    expect(meetsCriterion(pull, attempt('d', 5, 1))).toBe(true)
    expect(meetsCriterion(pull, attempt('d', 4, 3))).toBe(false)
    expect(attemptScore(pull, attempt('d', 4, 1))).toBeCloseTo(0.8)
    expect(criterionMet(pull, { attempts: [attempt('a', 3, 1), attempt('b', 5, 1)] })).toBe(true)
    expect(criterionMet(pull, { attempts: [], best: { value: 5, sets: 1, unit: 'reps', date: 'a' } })).toBe(true)
    expect(criterionMet(pull, null)).toBe(false)
  })

  test('melhor tentativa: maior nota; empate fica com o volume maior, depois a mais recente', () => {
    const frog = S('frog')
    expect(bestAttempt(frog, [attempt('2026-10-01', 8), attempt('2026-10-02', 6), attempt('2026-10-03', 9, 2)])).toEqual(attempt('2026-10-01', 8))
    expect(bestAttempt(frog, [attempt('2026-10-01', 10), attempt('2026-10-02', 15)])).toEqual(attempt('2026-10-02', 15))
    expect(bestAttempt(frog, [attempt('2026-10-01', 10), attempt('2026-10-05', 10)])).toEqual(attempt('2026-10-05', 10))
    expect(bestAttempt(frog, [])).toBeNull()
  })
})

describe('tentativas e conquista', () => {
  test('nova tentativa: melhor marca no formato gravado, em progresso, ordem por data', () => {
    const frog = S('frog')
    let entry = addAttempt(frog, null, attempt('2026-10-10', 6))
    expect(entry).toEqual({ status: 'em_progresso', best: { value: 6, sets: 3, unit: 's', date: '2026-10-10' }, attempts: [attempt('2026-10-10', 6)] })
    entry = addAttempt(frog, entry, attempt('2026-10-09', 8))
    expect(entry.attempts.map((item) => item.date)).toEqual(['2026-10-09', '2026-10-10'])
    expect(entry.best).toEqual({ value: 8, sets: 3, unit: 's', date: '2026-10-09' })
    expect(addAttempt(S('pull'), null, attempt('2026-10-10', 3, 1)).best.unit).toBe('reps')
  })

  test('até 20 tentativas: ficam as mais recentes; a melhor marca antiga continua', () => {
    const frog = S('frog')
    let entry = addAttempt(frog, null, attempt('2026-01-01', 10))
    for (let day = 1; day <= 25; day += 1) entry = addAttempt(frog, entry, attempt(`2026-09-${String(day).padStart(2, '0')}`, 5))
    expect(entry.attempts).toHaveLength(LIMITS.attempts)
    expect(entry.attempts[0].date).toBe('2026-09-06')
    expect(entry.best).toEqual({ value: 10, sets: 3, unit: 's', date: '2026-01-01' })
  })

  test('registrar depois de conquistar não desfaz a conquista', () => {
    const entry = addAttempt(S('frog'), done('2026-10-12'), attempt('2026-10-14', 12))
    expect(entry.status).toBe('conquistada')
    expect(entry.achievedAt).toBe('2026-10-12')
  })

  test('apagar tentativa: a melhor marca é refeita; sem tentativa e sem conquista a entrada some', () => {
    const frog = S('frog')
    let entry = addAttempt(frog, null, attempt('2026-10-10', 6))
    entry = addAttempt(frog, entry, attempt('2026-10-11', 9))
    const without = removeAttempt(frog, entry, 1)
    expect(without.best).toEqual({ value: 6, sets: 3, unit: 's', date: '2026-10-10' })
    expect(removeAttempt(frog, without, 0)).toBeNull()
    const conquered = removeAttempt(frog, conquer(without, '2026-10-12'), 0)
    expect(conquered).toMatchObject({ status: 'conquistada', attempts: [] })
  })

  test('conquistar e desfazer: a data e a validação saem juntas', () => {
    const entry = conquer(inProgress(), '2026-10-15')
    expect(entry).toMatchObject({ status: 'conquistada', achievedAt: '2026-10-15' })
    const undone = unconquer({ ...entry, validatedBy: { uid: 'joao', name: 'João', at: 1 } })
    expect(undone.status).toBe('em_progresso')
    expect(undone).not.toHaveProperty('achievedAt')
    expect(undone).not.toHaveProperty('validatedBy')
  })

  test('limpar para gravar: inteiros nas faixas, nota curta, nada de validatedBy', () => {
    const frog = S('frog')
    expect(sanitizeAttempt(frog, { date: '2026-10-15', value: 9.6, sets: 0, note: '  joelho   ok  ' })).toEqual({ date: '2026-10-15', value: 10, sets: 1, note: 'joelho ok' })
    expect(sanitizeAttempt(frog, { date: '2026-10-15', value: 5000, sets: 50, note: '' })).toEqual({ date: '2026-10-15', value: 3600, sets: 20 })
    const entry = sanitizeEntry(frog, { ...done('2026-10-15'), best: { value: 10, sets: 3, unit: 's', date: '2026-10-15' }, validatedBy: { uid: 'x' } })
    expect(entry).toEqual({ status: 'conquistada', best: { value: 10, sets: 3, unit: 's', date: '2026-10-15' }, attempts: [], achievedAt: '2026-10-15' })
    expect(sanitizeEntry(frog, inProgress([]))).toEqual({ status: 'em_progresso', best: null, attempts: [] })
  })
})

describe('XP e nível', () => {
  test('nível L começa em 25 × L × (L − 1) XP', () => {
    expect(levelInfo(0)).toMatchObject({ level: 1, inLevel: 0, needed: 50, ratio: 0 })
    expect(levelInfo(49).level).toBe(1)
    expect(levelInfo(50)).toMatchObject({ level: 2, start: 50, next: 150, inLevel: 0 })
    expect(levelInfo(100)).toMatchObject({ level: 2, inLevel: 50, ratio: 0.5 })
    expect(levelInfo(150).level).toBe(3)
    expect(levelInfo(6985).level).toBe(17)
    expect(levelInfo(-5).level).toBe(1)
  })

  test('só conta conquistada; o tier define o XP de cada uma', () => {
    const map = states({ hang: done(), push: done(), lean: inProgress(), frog: done() })
    expect(progressSummary(CATALOG, map)).toMatchObject({ xp: 40, conquered: 3, level: 1, pendingXp: 0 })
  })
})

describe('próxima skill recomendada', () => {
  test('do zero: a de menor tier da primeira trilha', () => {
    expect(recommendNext(CATALOG, states({})).id).toBe('hang')
  })

  test('na trilha mais avançada (mais XP), a disponível de menor tier', () => {
    expect(recommendNext(CATALOG, states({ push: done() })).id).toBe('hang')
    // Planche (lean, 35) passa a base (push, 10): a planche não tem nada aberto (tuck pede o frog), então a vez é da base.
    expect(recommendNext(CATALOG, states({ push: done(), lean: done() })).id).toBe('hang')
    expect(recommendNext(CATALOG, states({ push: done(), lean: done(), frog: done() })).id).toBe('tuck')
  })

  test('mesmo tier: a que já está em progresso vem antes', () => {
    expect(recommendNext(CATALOG, states({ push: inProgress() })).id).toBe('push')
  })

  test('trilha toda conquistada passa a vez; tudo conquistado não recomenda nada', () => {
    const allBase = { hang: done(), push: done(), pull: done() }
    expect(recommendNext(CATALOG, states(allBase)).id).toBe('frog')
    const all = Object.fromEntries(CATALOG.skills.map((item) => [item.id, done()]))
    expect(recommendNext(CATALOG, states(all))).toBeNull()
  })

  test('o que a conquista desbloqueia', () => {
    expect(unlocksOf(CATALOG, 'push', { skills: {} }).map((item) => item.id)).toEqual(['frog', 'lean'])
    expect(unlocksOf(CATALOG, 'frog', { skills: { push: done() } }).map((item) => item.id)).toEqual(['elbow'])
    expect(unlocksOf(CATALOG, 'frog', { skills: { push: done(), lean: done() } }).map((item) => item.id)).toEqual(['elbow', 'tuck'])
    expect(unlocksOf(CATALOG, 'frog', { skills: { push: done(), elbow: inProgress() } }).map((item) => item.id)).toEqual([])
  })
})

describe('personal e treino', () => {
  test('lista aguardando validação: só depois do vínculo, sem validação, da mais recente', () => {
    const progress = {
      skills: {
        hang: done('2026-10-02'),
        push: done('2026-10-12'),
        frog: done('2026-10-14'),
        lean: done('2026-10-13', { validatedBy: { uid: 'joao' } }),
        sumiu: done('2026-10-14'),
        elbow: inProgress(),
      },
    }
    expect(pendingValidations(CATALOG, progress, '2026-10-05').map((item) => item.skill.id)).toEqual(['frog', 'push'])
    expect(pendingValidations(CATALOG, progress, null)).toEqual([])
  })

  test('selo da sessão: exercício de progressão de uma skill em progresso (a de menor tier)', () => {
    const map = states({ push: done(), frog: inProgress(), lean: inProgress(), tuck: inProgress() })
    const targets = progressionTargets(CATALOG, map)
    expect(targets.get('frog-planche').id).toBe('frog')
    expect(targets.get('lean-planche').id).toBe('lean')
    expect(targets.get('tuck-planche-hold-assistida').id).toBe('tuck')
    expect(targets.has('pull-up')).toBe(false)
  })
})

describe('evolução: conquistas por mês, XP no tempo, conquista recente', () => {
  const progress = {
    skills: {
      hang: done('2026-08-20'),
      push: done('2026-10-01'),
      frog: done('2026-10-01'),
      lean: done('2026-10-14'),
      elbow: inProgress(),
    },
  }

  test('linha do tempo só com as que contam, na ordem; por mês e XP acumulado', () => {
    const map = deriveStates(CATALOG, progress, { coachSince: '2026-10-10' })
    const timeline = conquestTimeline(CATALOG, progress, map)
    expect(timeline.map((item) => item.skill.id)).toEqual(['hang', 'push', 'frog'])
    expect(conquestsByMonth(timeline, '2026-10-15', 3)).toEqual([
      { month: '2026-08', count: 1, xp: 10 },
      { month: '2026-09', count: 0, xp: 0 },
      { month: '2026-10', count: 2, xp: 30 },
    ])
    expect(xpSeries(timeline)).toEqual([
      { date: '2026-08-20', value: 10 },
      { date: '2026-10-01', value: 40 },
    ])
  })

  test('conquista recente dos últimos 7 dias (aguardando validação também aparece)', () => {
    const map = deriveStates(CATALOG, progress, { coachSince: '2026-10-10' })
    expect(recentConquest(CATALOG, progress, map, '2026-10-15')).toMatchObject({ skill: { id: 'lean' }, state: 'aguardando' })
    expect(recentConquest(CATALOG, progress, map, '2026-10-30')).toBeNull()
  })
})

describe('texto', () => {
  test('meta e tentativa', () => {
    expect(formatTarget(S('frog'))).toBe('3 × 10 s')
    expect(formatTarget(S('hang'))).toBe('30 s')
    expect(formatTarget(S('pull'))).toBe('5 reps')
    expect(formatTarget(S('push'))).toBe('3 × 10')
    expect(formatTarget({ kind: 'reps', target: { sets: 1, value: 5, perSide: true } })).toBe('5 de cada lado')
    expect(formatTarget({ kind: 'hold', target: { sets: 1, value: 45, perSide: true } })).toBe('45 s de cada lado')
    expect(formatTarget({ kind: 'reps', target: { sets: 1, value: 1 } })).toBe('1 rep')
    expect(formatAttempt(S('frog'), attempt('d', 8, 3))).toBe('3 × 8 s')
    expect(formatAttempt(S('hang'), attempt('d', 25, 1))).toBe('25 s')
    expect(formatAttempt(S('pull'), attempt('d', 4, 1))).toBe('4 reps')
    expect(formatAttempt(S('push'), attempt('d', 12, 3))).toBe('3 × 12')
  })

  test('critério sem a meta repetida no começo', () => {
    expect(criterionDetail({ ...S('frog'), criterion: '3 × 10 s segurados limpos, pés fora do chão' })).toBe('Segurados limpos, pés fora do chão')
    expect(criterionDetail({ ...S('hang'), criterion: '30 s pendurado, sem soltar a barra' })).toBe('Pendurado, sem soltar a barra')
    expect(criterionDetail({ ...S('pull'), criterion: '5 seguidas, queixo acima da barra' })).toBe('5 seguidas, queixo acima da barra')
    expect(criterionDetail({ ...S('frog'), criterion: '3 × 10 s' })).toBe('')
  })
})
