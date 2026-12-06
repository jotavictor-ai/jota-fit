#!/usr/bin/env node
// JF-07: prova offline de integridade. Compara o backup de antes (v1) com um backup de depois (v2),
// ambos no formato do jf-backup.mjs ({ caminho: dados }). Não acessa rede nem credencial.
// Passa só se: (1) todo documento fora do JF-07 é idêntico; (2) cada pai remontado dos filhos v2 é
// idêntico ao v1; (3) os únicos documentos novos são os filhos v2 previstos; (4) o perfil só ganhou activeProgramId.
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { joinFoodDay, joinProgram, joinSession } from '../src/lib/jf07-v2.js'
import { buildPlan } from './jf07-backfill-plan.mjs'

const [beforePath, afterPath] = process.argv.slice(2)
if (!beforePath || !afterPath) {
  console.error('Uso: node scripts/jf07-reconstruct-check.mjs <antes.json> <depois.json>')
  process.exit(2)
}
const before = JSON.parse(readFileSync(beforePath, 'utf8'))
const after = JSON.parse(readFileSync(afterPath, 'utf8'))
const plan = buildPlan(before)
const lookup = new Map(Object.entries(after))
const PARENT = /^users\/[^/]+\/(programs|sessions|foodDays)\/[^/]+$/
const META = { programs: ['dayCount', 'schemaVersion'], sessions: ['exerciseCount', 'schemaVersion'], foodDays: ['itemOrder', 'schemaVersion'] }
const CHILD_META = ['itemCount', 'setCount', 'schemaVersion']
const sorted = (value) => Array.isArray(value) ? value.map(sorted)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, sorted(v)]))
    : value
const same = (a, b) => isDeepStrictEqual(sorted(a), sorted(b))
const omit = (data, keys) => Object.fromEntries(Object.entries(data).filter(([k]) => !keys.includes(k)))
const errors = []

for (const [path, data] of Object.entries(before)) {
  const current = after[path]
  if (!current) { errors.push(`ausente depois: ${path}`); continue }
  const match = PARENT.exec(path)
  if (!match) {
    const isProfile = /^users\/[^/]+$/.test(path)
    const comparable = isProfile ? omit(current, ['activeProgramId']) : current
    if (!same(comparable, isProfile ? omit(data, ['activeProgramId']) : data)) errors.push(`documento alterado: ${path}`)
    continue
  }
  const kind = match[1]
  if (current.schemaVersion !== 2) { errors.push(`pai não migrado: ${path}`); continue }
  const join = { programs: joinProgram, sessions: joinSession, foodDays: joinFoodDay }[kind]
  let rebuilt
  try { rebuilt = join(current, path, lookup) } catch (error) { errors.push(error.message); continue }
  rebuilt = omit(rebuilt, META[kind])
  if (kind === 'programs' && 'active' in data) rebuilt.active = current.active
  const field = { programs: 'days', sessions: 'exercises' }[kind]
  if (field) rebuilt[field] = rebuilt[field].map((child) => omit(child, CHILD_META))
  if (!same(rebuilt, data)) errors.push(`pai remontado diferente do backup: ${path}`)
}

const expectedNew = new Set(plan.children.map((child) => child.path))
const extra = Object.keys(after).filter((path) => !(path in before) && !expectedNew.has(path))
const missingChildren = [...expectedNew].filter((path) => !(path in after))
if (extra.length) errors.push(`${extra.length} documento(s) inesperado(s), ex.: ${extra[0]}`)
if (missingChildren.length) errors.push(`${missingChildren.length} filho(s) v2 ausente(s), ex.: ${missingChildren[0]}`)
for (const pointer of plan.pointers) if (after[pointer.path]?.activeProgramId !== pointer.activeProgramId) errors.push(`ponteiro errado: ${pointer.path}`)

const summary = `antes ${Object.keys(before).length} docs; depois ${Object.keys(after).length} docs (= ${Object.keys(before).length} + ${expectedNew.size} filhos v2); ${plan.counts.parents} pais remontados`
if (errors.length) {
  console.error(`JF-07 reconstrução FALHOU (${errors.length}): ${summary}`)
  for (const error of errors.slice(0, 20)) console.error(` - ${error}`)
  process.exit(1)
}
console.log(`JF-07 reconstrução OK: ${summary}; demais documentos idênticos`)
