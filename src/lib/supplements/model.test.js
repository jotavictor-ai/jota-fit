import { describe, expect, test } from 'vitest'
import {
  LIMITS,
  buildSupplement,
  cleanSchedule,
  dayPlan,
  emptySupplementDay,
  isDueOn,
  itemLine,
  nextOrder,
  reorder,
  sanitizeMark,
  sanitizeSupplement,
  scheduleLabel,
  scheduledOn,
  setMark,
  sortItems,
  supplementForm,
  supplementProblem,
  takenOf,
} from './model.js'

// Semana de 12 a 18/out/2026: 12 = segunda (0), 15 = quinta (3), 18 = domingo (6).
const MON = '2026-10-12'
const TUE = '2026-10-13'
const WED = '2026-10-14'
const THU = '2026-10-15'
const FRI = '2026-10-16'
const SUN = '2026-10-18'

const item = (id, overrides = {}) => ({ id, kind: 'suplemento', name: id, dose: '', moment: 'manha', schedule: { type: 'diario' }, note: null, active: true, order: 0, ...overrides })

describe('frequência e dia da semana', () => {
  test('todo dia sempre; dias da semana pelo dia (0 = segunda); quando precisar nunca é previsto', () => {
    const daily = { type: 'diario' }
    const mwf = { type: 'dias', days: [0, 2, 4] }
    for (const date of [MON, TUE, THU, SUN]) expect(scheduledOn(daily, date)).toBe(true)
    expect([MON, TUE, WED, THU, FRI, SUN].map((date) => scheduledOn(mwf, date))).toEqual([true, false, true, false, true, false])
    expect(scheduledOn({ type: 'dias', days: [6] }, SUN)).toBe(true)
    expect(scheduledOn({ type: 'quando_precisar' }, MON)).toBe(false)
  })

  test('previsto = ativo e na frequência: pausado nunca é previsto', () => {
    expect(isDueOn(item('a'), THU)).toBe(true)
    expect(isDueOn(item('a', { active: false }), THU)).toBe(false)
    expect(isDueOn(item('a', { schedule: { type: 'dias', days: [0, 2, 4] } }), THU)).toBe(false)
    expect(isDueOn(item('a', { schedule: { type: 'quando_precisar' } }), THU)).toBe(false)
  })

  test('frequência limpa: dias sem repetir e em ordem; dias da semana sem dia não vale', () => {
    expect(cleanSchedule({ type: 'dias', days: [4, 0, 4, 9, -1, 2.5, '1'] })).toEqual({ type: 'dias', days: [0, 4] })
    expect(cleanSchedule({ type: 'dias', days: [] })).toBeNull()
    expect(cleanSchedule({ type: 'diario', days: [1] })).toEqual({ type: 'diario' })
    expect(cleanSchedule({ type: 'semanal' })).toEqual({ type: 'diario' })
    expect(cleanSchedule({ type: 'quando_precisar' })).toEqual({ type: 'quando_precisar' })
  })

  test('texto da frequência', () => {
    expect(scheduleLabel({ type: 'diario' })).toBe('Todo dia')
    expect(scheduleLabel({ type: 'quando_precisar' })).toBe('Quando precisar')
    expect(scheduleLabel({ type: 'dias', days: [0, 2, 4] })).toBe('Seg, Qua e Sex')
    expect(scheduleLabel({ type: 'dias', days: [0, 1, 2, 3, 4] })).toBe('Seg a Sex')
    expect(scheduleLabel({ type: 'dias', days: [5, 6] })).toBe('Sáb e Dom')
    expect(scheduleLabel({ type: 'dias', days: [6] })).toBe('Dom')
    expect(scheduleLabel({ type: 'dias', days: [0, 1, 2, 3, 4, 5, 6] })).toBe('Todo dia')
    expect(itemLine(item('a', { dose: '5 g' }))).toBe('5 g · Manhã · Todo dia')
    expect(itemLine(item('a', { moment: 'noite', schedule: { type: 'quando_precisar' } }))).toBe('Noite · Quando precisar')
  })
})

describe('cadastro', () => {
  test('o formulário vira o documento: textos limpos, dose livre (pode ficar vazia), observação vazia = null', () => {
    const form = { ...supplementForm(), name: '  Vitamina   D ', dose: ' 1 cápsula ', moment: 'almoco', note: '   ' }
    expect(supplementProblem(form)).toBeNull()
    expect(buildSupplement(form)).toEqual({ kind: 'suplemento', name: 'Vitamina D', dose: '1 cápsula', moment: 'almoco', schedule: { type: 'diario' }, note: null })
    expect(buildSupplement({ ...form, kind: 'medicamento', dose: '', scheduleType: 'dias', days: [4, 0] })).toMatchObject({ kind: 'medicamento', dose: '', schedule: { type: 'dias', days: [0, 4] } })
  })

  test('problemas: sem nome, textos acima do limite, dias da semana sem dia', () => {
    const form = { ...supplementForm(), name: 'Creatina' }
    expect(supplementProblem({ ...form, name: '   ' })).toBe('Dê um nome.')
    expect(supplementProblem({ ...form, name: 'x'.repeat(LIMITS.name + 1) })).toMatch(/Nome muito longo/)
    expect(supplementProblem({ ...form, dose: 'x'.repeat(LIMITS.dose + 1) })).toMatch(/Dose muito longa/)
    expect(supplementProblem({ ...form, note: 'x'.repeat(LIMITS.note + 1) })).toMatch(/Observação muito longa/)
    expect(supplementProblem({ ...form, scheduleType: 'dias', days: [] })).toBe('Escolha pelo menos um dia da semana.')
    expect(supplementProblem({ ...form, name: 'x'.repeat(LIMITS.name), dose: 'x'.repeat(LIMITS.dose), note: 'x'.repeat(LIMITS.note) })).toBeNull()
  })

  test('editar parte do que está gravado (inclusive dias da semana)', () => {
    const saved = item('a', { kind: 'medicamento', dose: 'dose do médico', moment: 'noite', schedule: { type: 'dias', days: [1, 3] }, note: 'Com água' })
    expect(supplementForm(saved)).toEqual({ kind: 'medicamento', name: 'a', dose: 'dose do médico', moment: 'noite', scheduleType: 'dias', days: [1, 3], note: 'Com água' })
    expect(supplementForm()).toMatchObject({ kind: 'suplemento', moment: 'manha', scheduleType: 'diario', days: [] })
  })

  test('antes de gravar: só as chaves do documento e nos limites', () => {
    const clean = sanitizeSupplement({ ...item('a'), id: 'a', kind: 'vitamina', moment: 'madrugada', order: 5000, extra: 1, schedule: { type: 'dias', days: [] } })
    expect(Object.keys(clean).sort()).toEqual(['active', 'dose', 'kind', 'moment', 'name', 'note', 'order', 'schedule'])
    expect(clean).toMatchObject({ kind: 'suplemento', moment: 'livre', order: LIMITS.order, schedule: { type: 'diario' }, active: true })
    expect(sanitizeSupplement({ ...item('b'), active: false, order: -3 })).toMatchObject({ active: false, order: 0 })
  })
})

describe('lista e ordem', () => {
  test('ordem da lista, empate pelo nome; próxima posição no fim', () => {
    const list = [item('Magnésio', { order: 2 }), item('creatina', { order: 0 }), item('Bcaa', { order: 0 })]
    expect(sortItems(list).map((entry) => entry.id)).toEqual(['Bcaa', 'creatina', 'Magnésio'])
    expect(nextOrder(list)).toBe(3)
    expect(nextOrder([])).toBe(0)
    expect(nextOrder([item('x', { order: LIMITS.order })])).toBe(LIMITS.order)
  })

  test('subir e descer: troca com o vizinho e grava só quem mudou; na ponta não faz nada', () => {
    const list = sortItems([item('a', { order: 0 }), item('b', { order: 1 }), item('c', { order: 2 })])
    expect(reorder(list, 2, -1)).toEqual([
      { id: 'c', order: 1 },
      { id: 'b', order: 2 },
    ])
    expect(reorder(list, 0, 1)).toEqual([
      { id: 'b', order: 0 },
      { id: 'a', order: 1 },
    ])
    expect(reorder(list, 0, -1)).toEqual([])
    expect(reorder(list, 2, 1)).toEqual([])
    // Ordem repetida (itens antigos): a lista fica 0, 1, 2.
    const messy = sortItems([item('a', { order: 0 }), item('b', { order: 0 }), item('c', { order: 0 })])
    expect(reorder(messy, 1, 1)).toEqual([
      { id: 'c', order: 1 },
      { id: 'b', order: 2 },
    ])
  })
})

describe('marcar no dia', () => {
  test('marcar e desmarcar mexem só no item; desfazer volta ao que era', () => {
    const before = { date: THU, taken: { b: { at: 100 } } }
    const marked = setMark(before, 'a', { at: 200 })
    expect(takenOf(marked)).toEqual({ a: { at: 200 }, b: { at: 100 } })
    const undone = setMark(marked, 'a', null)
    expect(undone).toEqual(before)
    // Desmarcar por engano e desfazer: volta com o horário de antes.
    expect(setMark(setMark(before, 'b', null), 'b', before.taken.b)).toEqual(before)
    expect(setMark(emptySupplementDay(THU), 'a', { at: 1 })).toEqual({ date: THU, taken: { a: { at: 1 } } })
  })

  test('marcação limpa: horário em ms inteiro, observação só quando tem texto; lixo no mapa é ignorado', () => {
    expect(sanitizeMark({ at: 1760536800000.7, note: '  ' })).toEqual({ at: 1760536800001 })
    expect(sanitizeMark({ at: -5, note: ' com comida ' })).toEqual({ at: 0, note: 'com comida' })
    expect(sanitizeMark(null)).toEqual({ at: 0 })
    expect(takenOf({ taken: { a: { at: 1 }, b: true, c: null, d: [1] } })).toEqual({ a: { at: 1 } })
    expect(takenOf({ taken: ['a'] })).toEqual({})
    expect(takenOf(null)).toEqual({})
  })
})

describe('o dia no Hoje', () => {
  const items = [
    item('magnesio', { moment: 'noite', order: 2 }),
    item('escitalopram', { kind: 'medicamento', moment: 'manha', order: 0 }),
    item('creatina', { moment: 'manha', order: 1 }),
    item('maca', { moment: 'manha', order: 3, schedule: { type: 'quando_precisar' } }),
    item('melatonina', { moment: 'noite', order: 4, schedule: { type: 'quando_precisar' } }),
    item('omega', { moment: 'almoco', order: 5, schedule: { type: 'dias', days: [0, 2, 4] } }),
    item('pausado', { moment: 'manha', order: 6, active: false }),
  ]

  test('previstos por momento (na ordem do dia), "quando precisar" à parte, pausado e fora do dia somem', () => {
    const plan = dayPlan(items, { date: THU, taken: { creatina: { at: 10 }, maca: { at: 11 } } }, THU)
    expect(plan.groups.map((group) => [group.label, group.entries.map((entry) => entry.item.id)])).toEqual([
      ['Manhã', ['escitalopram', 'creatina']],
      ['Noite', ['magnesio']],
    ])
    expect(plan.asNeeded.map((entry) => [entry.item.id, entry.taken])).toEqual([
      ['maca', true],
      ['melatonina', false],
    ])
    // "1 de 3": o "quando precisar" marcado não entra na conta.
    expect(plan).toMatchObject({ due: 3, done: 1, restDay: false })
    expect(plan.groups[0].entries[1]).toMatchObject({ taken: true, at: 10 })
  })

  test('na segunda o ômega (seg, qua e sex) aparece no almoço', () => {
    const plan = dayPlan(items, null, MON)
    expect(plan.groups.map((group) => group.id)).toEqual(['manha', 'almoco', 'noite'])
    expect(plan).toMatchObject({ due: 4, done: 0 })
  })

  test('sem nada previsto no dia (só "quando precisar" ou só outros dias): restDay; sem itens: nada', () => {
    expect(dayPlan([item('maca', { schedule: { type: 'quando_precisar' } })], null, THU)).toMatchObject({ due: 0, restDay: true })
    expect(dayPlan([item('omega', { schedule: { type: 'dias', days: [0] } })], null, THU)).toMatchObject({ due: 0, restDay: true, groups: [] })
    expect(dayPlan([], null, THU)).toMatchObject({ due: 0, done: 0, restDay: false, asNeeded: [] })
  })
})
