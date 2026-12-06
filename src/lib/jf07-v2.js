const indexId = (index, width) => String(index).padStart(width, '0')

export function chunksOf(items, size = 400) {
  if (!Number.isInteger(size) || size < 1 || size > 400) throw new RangeError('Lote deve ter entre 1 e 400 escritas.')
  const chunks = []
  for (let offset = 0; offset < items.length; offset += size) chunks.push(items.slice(offset, offset + size))
  return chunks
}

export function splitProgram(path, program) {
  const days = program.days ?? []
  const writes = [{ path, data: { ...program, days: [], dayCount: days.length, schemaVersion: 2 } }]
  days.forEach((day, dayIndex) => {
    const dayPath = `${path}/days/${indexId(dayIndex, 2)}`
    const items = day.items ?? []
    writes.push({ path: dayPath, data: { ...day, items: [], itemCount: items.length, schemaVersion: 2 } })
    items.forEach((item, itemIndex) => writes.push({ path: `${dayPath}/items/${indexId(itemIndex, 2)}`, data: item }))
  })
  return writes
}

export function splitSession(path, session) {
  const exercises = session.exercises ?? []
  const writes = [{ path, data: { ...session, exercises: [], exerciseCount: exercises.length, schemaVersion: 2 } }]
  exercises.forEach((exercise, exerciseIndex) => {
    const exercisePath = `${path}/exercises/${indexId(exerciseIndex, 2)}`
    const sets = exercise.sets ?? []
    writes.push({ path: exercisePath, data: { ...exercise, sets: [], setCount: sets.length, schemaVersion: 2 } })
    sets.forEach((set, setIndex) => writes.push({ path: `${exercisePath}/sets/${indexId(setIndex, 2)}`, data: set }))
  })
  return writes
}

export function splitFoodDay(path, day) {
  const items = day.items ?? []
  const order = items.map((item) => item.id)
  if (new Set(order).size !== order.length) throw new Error('Dia alimentar com IDs repetidos.')
  return [
    { path, data: { ...day, items: [], itemOrder: order, schemaVersion: 2 } },
    ...items.map((item) => ({ path: `${path}/items/${item.id}`, data: item })),
  ]
}

function required(lookup, path) {
  const data = lookup.get(path)
  if (!data) throw new Error(`Documento v2 incompleto: ${path}`)
  return data
}

export function joinProgram(program, path, lookup) {
  const days = Array.from({ length: program.dayCount ?? 0 }, (_, dayIndex) => {
    const dayPath = `${path}/days/${indexId(dayIndex, 2)}`
    const day = required(lookup, dayPath)
    const items = Array.from({ length: day.itemCount ?? 0 }, (_, itemIndex) => required(lookup, `${dayPath}/items/${indexId(itemIndex, 2)}`))
    return { ...day, items }
  })
  const { active: _active, ...rest } = program
  void _active
  return { ...rest, days }
}

export function joinSession(session, path, lookup) {
  const exercises = Array.from({ length: session.exerciseCount ?? 0 }, (_, exerciseIndex) => {
    const exercisePath = `${path}/exercises/${indexId(exerciseIndex, 2)}`
    const exercise = required(lookup, exercisePath)
    const sets = Array.from({ length: exercise.setCount ?? 0 }, (_, setIndex) => required(lookup, `${exercisePath}/sets/${indexId(setIndex, 2)}`))
    return { ...exercise, sets }
  })
  return { ...session, exercises }
}

export function joinFoodDay(day, path, lookup) {
  const order = day.itemOrder ?? Array.from({ length: day.itemCount ?? 0 }, (_, index) => indexId(index, 3))
  const items = order.map((id) => required(lookup, `${path}/items/${id}`))
  return { ...day, items }
}
