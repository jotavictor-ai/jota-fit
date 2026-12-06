#!/usr/bin/env node
// Lê exclusivamente um backup JSON (mapa path -> dados) e imprime um inventário sem valores pessoais.
import { readFileSync } from 'node:fs'

const inputIndex = process.argv.indexOf('--input')
const input = inputIndex < 0 ? null : process.argv[inputIndex + 1]
if (!input || input.startsWith('--')) {
  console.error('Uso: node scripts/jf07-inventario.mjs --input <backup.json>')
  process.exit(2)
}

const backup = JSON.parse(readFileSync(input, 'utf8'))
const TYPES = {
  programs: {
    field: 'days',
    parent: 'name goal active createdBy createdByName days videoUrls createdAt updatedAt schemaVersion dayIds',
    outer: 'id name focus items',
    inner: 'id exerciseId ex sets repMin repMax loadKg durationSec distanceM restSec groupId note videoUrl',
    ex: 'name group primary secondary view focus equipment tracking custom steps',
  },
  sessions: {
    field: 'exercises',
    parent: 'programId programName dayId dayName status startedAt finishedAt durationSec date retro note exercises totals prs muscles previous activeLock createdAt updatedAt schemaVersion exerciseIds',
    outer: 'itemId exerciseId ex target sets groupId skipped swappedFrom',
    inner: 'type weightKg reps durationSec distanceM assist height done doneAt pr',
    ex: 'name group primary secondary view focus equipment tracking custom',
    target: 'sets repMin repMax loadKg durationSec distanceM restSec',
  },
  foodDays: {
    field: 'items',
    parent: 'date items waterMl totals goalSnapshot updatedAt schemaVersion itemIds',
    outer: 'id slot foodId name brand qty per kcal proteinG carbsG fatG fiberG source createdAt',
    qty: 'servings grams',
    per: 'label grams kcal proteinG carbsG fatG fiberG',
  },
}

const keys = (value) => value && typeof value === 'object' && !Array.isArray(value) ? Object.keys(value).sort() : []
const allowed = (text) => new Set(text.split(' '))
const shape = (value) => keys(value).join(',') || '(vazio ou não objeto)'
const max = (values) => Math.max(0, ...values)
const summaries = []
const unexpected = new Map()

for (const [kind, spec] of Object.entries(TYPES)) {
  const docs = Object.entries(backup).filter(([path]) => new RegExp('^users/[^/]+/' + kind + '/[^/]+$').test(path)).map(([, value]) => value)
  const outer = docs.flatMap((doc) => Array.isArray(doc[spec.field]) ? doc[spec.field] : [])
  const inner = outer.flatMap((entry) => Array.isArray(entry?.items ?? entry?.sets) ? entry.items ?? entry.sets : [])
  const forms = new Map()
  const check = (label, values, fields) => {
    const valid = allowed(fields)
    for (const value of values) {
      for (const key of keys(value)) {
        if (!valid.has(key)) unexpected.set(kind + '/' + label + '.' + key, (unexpected.get(kind + '/' + label + '.' + key) ?? 0) + 1)
      }
    }
  }
  for (const doc of docs) forms.set(shape(doc), (forms.get(shape(doc)) ?? 0) + 1)
  check('pai', docs, spec.parent)
  check(spec.field.slice(0, -1), outer, spec.outer)
  if (spec.inner) check('itemOuSerie', inner, spec.inner)
  if (spec.ex) check('ex', kind === 'programs' ? inner.map((entry) => entry.ex) : outer.map((entry) => entry.ex), spec.ex)
  if (spec.target) check('target', outer.map((entry) => entry.target), spec.target)
  if (spec.qty) check('qty', outer.map((entry) => entry.qty), spec.qty)
  if (spec.per) check('per', outer.map((entry) => entry.per), spec.per)
  const bytes = docs.map((doc) => Buffer.byteLength(JSON.stringify(doc)))
  const outerSizes = docs.map((doc) => Array.isArray(doc[spec.field]) ? doc[spec.field].length : 0)
  const innerSizes = outer.map((entry) => Array.isArray(entry?.items ?? entry?.sets) ? (entry.items ?? entry.sets).length : 0)
  summaries.push({ kind, count: docs.length, maxBytes: max(bytes), maxOuter: max(outerSizes), maxInner: max(innerSizes), forms })
}

console.log('# Inventário JF-07\n')
console.log('| Coleção | Documentos | Maior JSON (bytes) | Máx. lista pai | Máx. lista interna |')
console.log('| --- | ---: | ---: | ---: | ---: |')
for (const row of summaries) console.log(`| ${row.kind} | ${row.count} | ${row.maxBytes} | ${row.maxOuter} | ${row.maxInner} |`)
console.log('\n## Formas dos documentos pais\n')
for (const row of summaries) {
  console.log(`### ${row.kind}\n`)
  for (const [form, count] of row.forms) console.log(`- ${count}×: ${form}`)
  console.log()
}
console.log('## Campos fora do contrato atual\n')
if (!unexpected.size) console.log('Nenhum campo inesperado nas camadas inspecionadas.')
else for (const [field, count] of [...unexpected].sort(([a], [b]) => a.localeCompare(b))) console.log(`- ${field}: ${count} ocorrência(s)`)
