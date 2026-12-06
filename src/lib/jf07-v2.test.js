import { expect, test } from 'vitest'
import { chunksOf, splitProgram, splitSession, splitFoodDay, joinProgram, joinSession, joinFoodDay } from './jf07-v2'

test('programa v2 usa IDs de posição estáveis e lotes de no máximo 400 escritas', () => {
  const item = { id: 'i', exerciseId: 'ex', ex: { name: 'X' }, sets: 1, restSec: 0 }
  const days = Array.from({ length: 14 }, (_, d) => ({ id: `d${d}`, name: `Treino ${d}`, focus: '', items: Array.from({ length: 30 }, (_, i) => ({ ...item, id: `i${i}` })) }))
  const writes = splitProgram('users/ana/programs/p1', { name: 'P', days, active: true })
  expect(writes).toHaveLength(435)
  expect(chunksOf(writes, 400).map((chunk) => chunk.length)).toEqual([400, 35])
  expect(writes[0].data).toMatchObject({ schemaVersion: 2, days: [], dayCount: 14 })
  expect(writes.find((write) => write.path.endsWith('/days/13/items/29')).data.id).toBe('i29')
})

test('sessão v2 separa 40 exercícios e 800 séries sem concluir o pai antes dos filhos', () => {
  const exercises = Array.from({ length: 40 }, (_, e) => ({ itemId: `i${e}`, exerciseId: 'ex', ex: { name: 'X' }, target: { sets: 20, restSec: 0 }, sets: Array.from({ length: 20 }, () => ({ type: 'work', done: true })) }))
  const writes = splitSession('users/ana/sessions/s1', { status: 'done', exercises })
  expect(writes).toHaveLength(841)
  expect(writes[0].data).toMatchObject({ status: 'done', schemaVersion: 2, exercises: [], exerciseCount: 40 })
  expect(chunksOf(writes, 400).map((chunk) => chunk.length)).toEqual([400, 400, 41])
  expect(writes.find((write) => write.path.endsWith('/exercises/39/sets/19')).data.done).toBe(true)
})

test('dia alimentar v2 preserva ordem e IDs estáveis dos 120 itens', () => {
  const items = Array.from({ length: 120 }, (_, n) => ({ id: `item${n}`, kcal: n }))
  const writes = splitFoodDay('users/ana/foodDays/2026-10-16', { date: '2026-10-16', items })
  expect(writes).toHaveLength(121)
  expect(writes[0].data).toMatchObject({ items: [], itemOrder: items.map((item) => item.id), schemaVersion: 2 })
  expect(writes[120].path).toBe('users/ana/foodDays/2026-10-16/items/item119')
  expect(writes[120].data).toEqual(items[119])
})

test('leitura v2 recompõe a ordem e recusa filho ausente', () => {
  const program = splitProgram('users/ana/programs/p1', { name: 'P', days: [{ id: 'a', name: 'A', focus: '', items: [{ id: 'x' }, { id: 'y' }] }] })
  const lookup = new Map(program.slice(1).map(({ path, data }) => [path, data]))
  expect(joinProgram(program[0].data, program[0].path, lookup).days[0].items.map((item) => item.id)).toEqual(['x', 'y'])
  lookup.delete('users/ana/programs/p1/days/00/items/01')
  expect(() => joinProgram(program[0].data, program[0].path, lookup)).toThrow(/incompleto/i)

  const session = splitSession('users/ana/sessions/s1', { exercises: [{ itemId: 'a', sets: [{ done: true }] }] })
  expect(joinSession(session[0].data, session[0].path, new Map(session.slice(1).map(({ path, data }) => [path, data]))).exercises[0].sets).toEqual([{ done: true }])
  const food = splitFoodDay('users/ana/foodDays/d1', { items: [{ id: 'a' }] })
  expect(joinFoodDay(food[0].data, food[0].path, new Map(food.slice(1).map(({ path, data }) => [path, data]))).items).toEqual([{ id: 'a' }])
})
