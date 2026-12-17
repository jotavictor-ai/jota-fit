import { describe, expect, it } from 'vitest'
import raw from '../../../public/catalog/skills.v1.json'
import exercises from '../../../public/catalog/exercises.v1.json'
import { indexCatalog } from './catalog.js'
import { currentStep, resolveLadderDay, withTestStart } from './ladder.js'
import { deriveStates, recommendNext } from './model.js'
import { createItem, sanitizeProgram } from '../program/model.js'
import { createSession } from '../training/session.js'

const catalog = indexCatalog(raw)
const library = new Map(exercises.items.map((ex) => [ex.id, ex]))
const achieved = { status: 'conquistada' }
const progress = (...ids) => ({ skills: Object.fromEntries(ids.map((id) => [id, achieved])) })
const items = [createItem(library.get('barbell-bench-press'), () => 'supino')]
const day = { id: 'd1', name: 'Treino A', focus: '', split: 'push', ladderTrack: 'empurrar-cima', items }
const resolve = (source, record = progress()) => resolveLadderDay(source, catalog, record, library)
const exerciseIds = (d) => d.items.map((item) => item.exerciseId)

describe('degrau atual', () => {
  it('usa a ordem do arquivo, inclusive quando a dificuldade do próximo degrau é menor', () => {
    expect(currentStep(catalog, 'empurrar-cima', progress()).id).toBe('flexao-ombro-frente')
    expect(currentStep(catalog, 'empurrar-cima', progress('flexao-ombro-frente')).id).toBe('flexao-escapular')
  })

  it('uma tentativa e uma conquista fora de ordem não pulam o primeiro degrau pendente', () => {
    const record = progress('chute-parada')
    record.skills['flexao-ombro-frente'] = { status: 'em_progresso' }
    expect(currentStep(catalog, 'empurrar-cima', record).id).toBe('flexao-ombro-frente')
  })

  it('finaliza o caminho principal mesmo se ainda faltar uma variante', () => {
    const main = raw.skills.filter((skill) => skill.track === 'empurrar-frente' && !skill.variantOf)
    expect(currentStep(catalog, 'empurrar-frente', progress(...main.map((skill) => skill.id)))).toBeNull()
    expect(currentStep(catalog, 'inexistente', progress())).toBeNull()
  })
})

describe('degrau de início do teste de 1 minuto', () => {
  const start = { 'empurrar-frente': 'flexao-diamante', 'puxar-vertical': 'barra-10', core: 'canoa', agachamento: 'afundo' }

  it('começa pelo degrau do teste quando ele está mais adiante, sem conquistar nada', () => {
    const record = withTestStart(progress(), start)
    expect(currentStep(catalog, 'empurrar-frente', record).id).toBe('flexao-diamante')
    expect(currentStep(catalog, 'puxar-vertical', record).id).toBe('barra-10')
    expect(record.skills).toEqual({})
    expect(currentStep(catalog, 'empurrar-frente', progress()).id).not.toBe('flexao-diamante')
  })

  it('progresso real à frente do teste vence; degrau do teste já feito é ignorado', () => {
    const ids = raw.skills.filter((skill) => skill.track === 'puxar-vertical' && !skill.variantOf).map((skill) => skill.id)
    const beyond = ids.slice(0, ids.indexOf('barra-10') + 2)
    const real = currentStep(catalog, 'puxar-vertical', progress(...beyond))
    expect(currentStep(catalog, 'puxar-vertical', withTestStart(progress(...beyond), start)).id).toBe(real.id)
    expect(currentStep(catalog, 'puxar-vertical', withTestStart(progress('barra-10'), start)).id)
      .toBe(currentStep(catalog, 'puxar-vertical', progress('barra-10')).id)
  })

  it('trilha sem degrau no teste ou degrau de outra trilha não muda nada', () => {
    expect(currentStep(catalog, 'empurrar-cima', withTestStart(progress(), start)).id).toBe('flexao-ombro-frente')
    expect(currentStep(catalog, 'empurrar-cima', withTestStart(progress(), { 'empurrar-cima': 'barra-10' })).id).toBe('flexao-ombro-frente')
    expect(withTestStart(progress(), null)).toEqual(progress())
  })

  it('o Treine agora aponta o degrau do teste da trilha recomendada', () => {
    const states = deriveStates(catalog, progress(), { coachSince: null })
    const plain = recommendNext(catalog, states)
    const tested = recommendNext(catalog, states, { [plain.track]: catalog.skills.findLast((skill) => skill.track === plain.track && !skill.variantOf).id })
    expect(tested.track).toBe(plain.track)
    expect(tested.tier).toBeGreaterThan(plain.tier)
    expect(recommendNext(catalog, states, null).id).toBe(plain.id)
  })
})

describe('montagem do dia', () => {
  it('abre Push pelo exercício do degrau, mantém a musculação e termina com core', () => {
    const resolved = resolve(day)
    expect(exerciseIds(resolved)).toEqual(['flexao-ombro-frente', 'barbell-bench-press', 'prancha'])
    expect(resolved.items[0]).toMatchObject({ sets: 3, repMin: 8, repMax: 8 })
    expect(resolved.items.at(-1)).toMatchObject({ sets: 1, durationSec: 60 })
  })

  it('mantém a barra fixa no Pull, inclusive quando a trilha termina', () => {
    const pull = { ...day, split: 'pull', ladderTrack: 'puxar-vertical' }
    expect(exerciseIds(resolve(pull))).toEqual(['dead-hang', 'barbell-bench-press', 'pull-up', 'prancha'])
    const all = raw.skills.filter((s) => s.track === 'puxar-vertical').map((s) => s.id)
    expect(exerciseIds(resolve(pull, progress(...all)))).toEqual(['barbell-bench-press', 'pull-up', 'prancha'])
  })

  it('quando o degrau já é a barra fixa, ele também vale como a série do Pull', () => {
    const pull = { ...day, split: 'pull', ladderTrack: 'puxar-vertical' }
    const resolved = resolve(pull, progress('dead-hang', 'barra-escapular', 'barra-negativa'))
    expect(exerciseIds(resolved)).toEqual(['pull-up', 'barbell-bench-press', 'prancha'])
  })

  it('respeita a barra prescrita e leva ao fim o bloco de core com seu bi-set intacto', () => {
    const bar = { ...createItem(library.get('pull-up'), () => 'barra-fixa'), sets: 4 }
    const plank = { ...createItem(library.get('prancha'), () => 'prancha'), groupId: 'g1', durationSec: 45 }
    const side = { ...createItem(library.get('prancha-lateral'), () => 'lateral'), groupId: 'g1' }
    const pull = { ...day, split: 'pull', ladderTrack: 'puxar-vertical', items: [plank, side, bar] }
    expect(resolve(pull).items.slice(1)).toEqual([bar, plank, side])
  })

  it('em Pernas, aceita a trilha escolhida e dispensa core e barra automáticos', () => {
    const legs = { ...day, split: 'legs', ladderTrack: 'extensao-perna' }
    expect(exerciseIds(resolve(legs))).toEqual(['nordica-inversa-parcial', 'barbell-bench-press'])
    expect(exerciseIds(resolve({ ...legs, ladderTrack: 'puxar-vertical' }))).toEqual(['barbell-bench-press'])
  })

  it('o split sozinho mantém core e barra no Pull sem ativar o degrau de abertura', () => {
    expect(exerciseIds(resolve({ ...day, split: 'pull', ladderTrack: null }))).toEqual(['barbell-bench-press', 'pull-up', 'prancha'])
  })

  it('concluir a trilha de abertura encerra o bloco sem remover a musculação nem o core', () => {
    const all = raw.skills.filter((s) => s.track === 'empurrar-cima' || s.track === 'core').map((s) => s.id)
    const result = resolve(day, progress(...all))
    expect(result.openingSkillId).toBeUndefined()
    expect(exerciseIds(result)).toEqual(['barbell-bench-press', 'prancha'])
  })

  it('leva o exercício já prescrito ao topo uma única vez e conserva as séries e o descanso', () => {
    const planned = { ...createItem(library.get('flexao-ombro-frente'), () => 'ombro'), sets: 4, restSec: 90, repMin: 6 }
    const result = resolve({ ...day, items: [...items, planned] })
    expect(exerciseIds(result)).toEqual(['flexao-ombro-frente', 'barbell-bench-press', 'prancha'])
    expect(result.items[0]).toMatchObject({ id: 'ombro', sets: 4, restSec: 90, repMin: 6 })
    expect(result.openingSkillId).toBe('flexao-ombro-frente')
  })

  it('preserva programas antigos sem split', () => {
    const old = { id: 'd1', name: 'Treino A', focus: '', items }
    expect(resolve(old)).toBe(old)
    expect(sanitizeProgram({ name: 'Força', days: [old] }).days[0]).toEqual(old)
  })

  it('duas sessões usam degraus diferentes sem alterar o programa salvo nem a primeira sessão', () => {
    const saved = { id: 'p1', ...sanitizeProgram({ name: 'Força', days: [day] }) }
    const before = structuredClone(saved)
    const start = (record) => createSession({ program: saved, day: resolve(saved.days[0], record), now: 1000, date: '2026-12-05' })
    const first = start(progress())
    const next = start(progress('flexao-ombro-frente'))
    expect(first.exercises[0].exerciseId).toBe('flexao-ombro-frente')
    expect(next.exercises[0].exerciseId).toBe('scapula-push-up')
    expect(saved).toEqual(before)
    expect(saved.days[0]).toMatchObject({ split: 'push', ladderTrack: 'empurrar-cima', items })
  })
})
