import { describe, expect, test } from 'vitest'
import catalog from '../../../public/catalog/skills.v1.json'
import { formatSet } from '../training/format.js'
import { applyToExerciseStats } from '../training/stats.js'
import { indexCatalog } from './catalog.js'
import {
  addAttempt, attemptScore, confirmTechnique, criterionMet, deriveStates, entryScore, formatAttempt, isAchieved,
  meetsCriterion, removeAttempt, sanitizeEntry, skillState, storedSummary, trainingAttempts,
} from './model.js'

const tree = indexCatalog(catalog)
const skill = (id) => tree.byId.get(id)
const date = '2026-12-05'
const attempt = (value, sets = 1, extra = {}) => ({ date, value, sets, ...extra })
const testNow = { testNow: true, today: date }
const clean = skill('muscle-up-limpo')

describe('árvore v2: critério da tentativa', () => {
  test('Pull mantém as duas séries distintas da sessão ao histórico e ao detalhe da skill', () => {
    const sets = [{ type: 'work', done: true, reps: 8, assist: ['medium'] }, { type: 'work', done: true, reps: 2 }]
    const stats = applyToExerciseStats(null, { sessionId: 'pull-ficticio', date, sets, tracking: 'reps' })
    for (const rows of [sets, stats.history[0].sets]) {
      expect(rows.map((row) => formatSet(row, 'reps'))).toEqual(['8 reps (médio)', '2 reps'])
    }
    const barra = skill('barra-explosiva')
    const [band, free] = trainingAttempts(barra, stats.last)
    expect([band, free]).toEqual([attempt(8, 1, { assist: ['medium'] }), attempt(2)])
    expect(formatAttempt(barra, band)).toContain('médio')
    for (const id of ['barra-explosiva', 'muscle-up', 'muscle-up-limpo']) {
      const node = skill(id)
      const entry = addAttempt(node, null, band, testNow)
      expect(isAchieved(entry), id).toBe(false)
      expect(entry.best).toBeNull()
      expect(attemptScore(node, band)).toBe(0)
    }
    const entry = addAttempt(barra, addAttempt(barra, null, band, testNow), free, testNow)
    expect(entry.best.value).toBe(2)
    expect(entry.attempts).toEqual([band, free])
    expect(criterionMet(barra, entry)).toBe(false)
  })

  test('séries do treino só se agrupam na mesma combinação, fora aquecimento e séries por fazer', () => {
    const node = skill('barra-explosiva-elastico')
    const sets = [
      { reps: 8, assist: ['strong'] }, { reps: 6, assist: ['strong'] }, { reps: 5, assist: ['strong'] },
      { reps: 12, assist: ['medium', 'thin'] }, { reps: 7 },
      { reps: 50, assist: ['strong'], type: 'warmup' }, { reps: 50, done: false },
    ]
    const rows = trainingAttempts(node, { date, sets })
    expect(rows).toEqual([attempt(5, 3, { assist: ['strong'] }), attempt(12, 1, { assist: ['medium', 'thin'] }), attempt(7)])
    expect(rows.map((row) => meetsCriterion(node, row))).toEqual([true, false, false])
    expect(trainingAttempts({ kind: 'hold', target: { sets: 1, value: 10 } }, { date, sets: [{ durationSec: 12 }] })).toEqual([attempt(12)])
  })

  test.each([['grosso', 'strong'], ['medio', 'medium'], ['fino', 'thin']])('HSPU aberto com elástico %s só vale na faixa exata', (suffix, band) => {
    const node = skill('hspu-straddle-elastico-' + suffix)
    const row = attempt(3, 3, { assist: [band] })
    expect(meetsCriterion(node, row)).toBe(true)
    expect(meetsCriterion(node, attempt(3, 3))).toBe(false)
    expect(meetsCriterion(node, { ...row, assist: [band, 'xstrong'] })).toBe(false)
    expect(isAchieved(addAttempt(skill('hspu-straddle'), null, row, testNow))).toBe(false)
    expect(sanitizeEntry(node, addAttempt(node, null, row)).best.assist).toEqual([band])
  })

  test('pike, nórdica e barra assistidas pedem elástico; a transição aceita também barra baixa', () => {
    for (const id of ['pike-elastico', 'nordica-elastico', 'barra-explosiva-elastico', 'transicao-pendulo']) {
      const node = skill(id)
      expect(meetsCriterion(node, attempt(10, 3, { assist: ['medium', 'thin'] }))).toBe(true)
      expect(meetsCriterion(node, attempt(10, 3))).toBe(id === 'transicao-pendulo')
    }
  })

  test.each([false, true])('3 reps só conquistam com os dois itens da mesma tentativa (Testar agora = %s)', (testing) => {
    const options = { testNow: testing, today: date }
    const pending = addAttempt(clean, null, attempt(3), options)
    expect(pending.status).toBe('aguardando_tecnica')
    expect(isAchieved(pending)).toBe(false)
    expect(criterionMet(clean, pending)).toBe(false)
    const partial = confirmTechnique(clean, pending, pending.best, [0], date)
    expect(partial.attempts[0].checked).toEqual([0])
    expect(isAchieved(partial)).toBe(false)
    expect(entryScore(clean, pending)).toBeLessThan(entryScore(clean, partial))
    expect(entryScore(clean, partial)).toBeLessThan(1)
    const independent = addAttempt(clean, partial, attempt(3, 1, { checked: [1] }), options)
    expect(criterionMet(clean, independent)).toBe(false)
    const confirmed = confirmTechnique(clean, partial, partial.best, [0, 1], date)
    expect(confirmed.status).toBe('conquistada')
    expect(entryScore(clean, confirmed)).toBe(1)
    expect(criterionMet(clean, confirmed)).toBe(true)
    expect(confirmed.attempts).toEqual([attempt(3, 1, { checked: [0, 1] })])
    expect(isAchieved(addAttempt(clean, null, attempt(3, 1, { checked: [0, 1] }), options))).toBe(true)
    expect(isAchieved(addAttempt(clean, null, attempt(2, 1, { checked: [0, 1] }), options))).toBe(false)
  })

  test('o personal confirma a técnica só com validatedBy; desfazer volta à pendência', () => {
    const pending = addAttempt(clean, null, attempt(3), testNow)
    const context = { coachSince: date }
    const view = (entry) => ({ skills: { [clean.id]: entry } })
    expect(storedSummary(tree, view(pending), context).xp).toBe(0)
    const validated = { ...pending, validatedBy: { uid: 'personal-ficticio' } }
    expect(skillState(clean, view(validated), context)).toBe('conquistada')
    expect(storedSummary(tree, view(validated), context).xp).toBe(clean.xp)
    expect(isAchieved(pending)).toBe(false)
    const self = confirmTechnique(clean, pending, pending.best, [0, 1], date)
    expect(skillState(clean, view(self), context)).toBe('aguardando')
  })

  test('uma técnica validada continua ligada à marca até a pessoa registrar outra completa', () => {
    const pending = addAttempt(clean, null, attempt(3), testNow)
    const validated = { ...pending, validatedBy: { uid: 'personal-ficticio' } }
    const other = addAttempt(clean, validated, attempt(5), testNow)
    expect(other.best).toEqual(pending.best)
    const trimmed = removeAttempt(clean, other, 0)
    expect(trimmed.best).toEqual(pending.best)
    expect(trimmed.attempts).toEqual([attempt(5)])
    expect(isAchieved(trimmed)).toBe(true)
    const complete = addAttempt(clean, trimmed, attempt(4, 1, { checked: [0, 1] }), testNow)
    expect(complete.status).toBe('conquistada')
    expect(complete.best.checked).toEqual([0, 1])
    expect(complete.validatedBy).toEqual(validated.validatedBy)
  })

  test('tentativas anteriores ao checklist podem ser confirmadas, e uma conquista antiga preserva a marca', () => {
    const old = { status: 'em_progresso', best: { ...attempt(3), unit: 'reps' }, attempts: [attempt(3)] }
    expect(confirmTechnique(clean, old, old.best, [1], date).status).toBe('aguardando_tecnica')
    const earned = { ...old, status: 'conquistada', achievedAt: date }
    expect(addAttempt(clean, earned, attempt(5)).best).toEqual(old.best)
    expect(addAttempt(clean, earned, attempt(4, 1, { checked: [0, 1] })).best.value).toBe(4)
  })

  test('confirmação posterior continua ligada à marca; apagar a marca retira a pendência', () => {
    const pending = addAttempt(clean, null, attempt(3), testNow)
    const latest = addAttempt(clean, pending, attempt(2, 1, { assist: ['thin'] }), testNow)
    const without = removeAttempt(clean, latest, 0)
    expect(without).toMatchObject({ status: 'em_progresso', best: null })
    expect(without).not.toHaveProperty('achievedAt')
    expect(confirmTechnique(clean, without, pending.best, [0, 1], date)).toEqual(without)
    let trimmed = pending
    for (let i = 0; i < 20; i++) trimmed = addAttempt(clean, trimmed, attempt(1))
    expect(criterionMet(clean, confirmTechnique(clean, trimmed, trimmed.best, [0, 1], date))).toBe(true)
  })

  test('Testar agora conquista um degrau bloqueado, abre o seguinte e preserva os anteriores', () => {
    const node = skill('straddle-back-lever')
    expect(skillState(node, { skills: {} })).toBe('bloqueada')
    const entry = addAttempt(node, null, attempt(10), testNow)
    const progress = { skills: { [node.id]: entry } }
    const states = deriveStates(tree, progress)
    expect(states.get(node.id)).toBe('conquistada')
    expect(states.get('back-lever')).toBe('disponivel')
    for (const id of node.prereqs) expect(states.get(id)).toBe('bloqueada')
    const coached = deriveStates(tree, progress, { coachSince: date })
    expect(coached.get(node.id)).toBe('aguardando')
    expect(coached.get('back-lever')).toBe('disponivel')
  })
})
