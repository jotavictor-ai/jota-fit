import { splitFoodDay, splitProgram, splitSession } from '../src/lib/jf07-v2.js'

const SPLIT = { programs: splitProgram, sessions: splitSession, foodDays: splitFoodDay }
const PATH = /^users\/([^/]+)\/(programs|sessions|foodDays)\/([^/]+)$/

function unique(values, label) {
  if (new Set(values).size !== values.length) throw new Error(`IDs repetidos em ${label}.`)
}

function checkShape(kind, data, path) {
  const field = { programs: 'days', sessions: 'exercises', foodDays: 'items' }[kind]
  if (!Array.isArray(data?.[field])) throw new Error(`Lista ${field} inválida em ${path}.`)
  if (kind === 'programs') {
    unique(data.days.map((day) => day.id), path)
    for (const day of data.days) {
      if (!Array.isArray(day.items)) throw new Error(`Itens inválidos em ${path}.`)
      unique(day.items.map((item) => item.id), path)
    }
  }
  if (kind === 'sessions') {
    unique(data.exercises.map((exercise) => exercise.itemId), path)
    for (const exercise of data.exercises) if (!Array.isArray(exercise.sets)) throw new Error(`Séries inválidas em ${path}.`)
  }
  if (kind === 'foodDays') unique(data.items.map((item) => item.id), path)
}

export function buildPlan(backup) {
  const parents = []
  const children = []
  const activeByOwner = new Map()
  const counts = { programs: 0, sessions: 0, foodDays: 0, parents: 0, children: 0, v2Documents: 0, pointers: 0 }
  for (const [path, data] of Object.entries(backup)) {
    const match = PATH.exec(path)
    if (!match) continue
    const [, uid, kind, id] = match
    checkShape(kind, data, path)
    const writes = SPLIT[kind](path, data)
    parents.push({ path, source: data, data: writes[0].data })
    children.push(...writes.slice(1))
    counts[kind] += 1
    if (kind === 'programs' && data.active === true) {
      if (activeByOwner.has(uid)) throw new Error(`Dois programas ativos legados para o mesmo dono.`)
      activeByOwner.set(uid, id)
    }
  }
  unique(children.map((write) => write.path), 'filhos v2')
  const pointers = [...activeByOwner].map(([uid, id]) => ({ path: `users/${uid}`, activeProgramId: id }))
  counts.parents = parents.length
  counts.children = children.length
  counts.v2Documents = counts.parents + counts.children
  counts.pointers = pointers.length
  return { parents, children, pointers, counts }
}
