#!/usr/bin/env node
// Gera public/catalog/exercises.v1.json com o export da Praxis e os movimentos da árvore.
// Só texto e estrutura (dataset MIT): nenhuma URL de mídia sai daqui.
//
// Uso: node scripts/build-catalog.mjs <caminho/praxis-exercises.json>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'
import { CURATED } from '../src/lib/catalog/aliases.js'
import { buildCatalog } from '../src/lib/catalog/build.js'
import { appendSkillExercises } from '../src/lib/catalog/skill-exercises.js'
import { ROOT, readSkillSources } from './skills-sources.mjs'

const [source] = process.argv.slice(2)
if (!source) {
  console.error('uso: node scripts/build-catalog.mjs <caminho/praxis-exercises.json>')
  process.exit(1)
}

const rows = JSON.parse(readFileSync(resolve(source), 'utf8'))
if (!Array.isArray(rows)) {
  console.error('Erro: o arquivo precisa ser uma lista de exercícios.')
  process.exit(1)
}

const { items: praxis, report } = buildCatalog(rows, CURATED)
const missing = CURATED.filter((entry) => !praxis.some((item) => item.aliases === entry.aliases))
if (missing.length) {
  console.error(`Erro: curadoria aponta para exercícios que não existem: ${missing.map((entry) => entry.ext).join(', ')}`)
  process.exit(1)
}
if (report.withoutGroup.length) {
  console.error(`Erro: sem grupo: ${report.withoutGroup.join('; ')}`)
  process.exit(1)
}

const manifest = 'content/exercises/arvore.yaml'
let items
try {
  const additions = parse(readFileSync(resolve(ROOT, manifest), 'utf8'))
  if (!Array.isArray(additions)) throw new Error('A fonte de exercícios precisa ser uma lista.')
  items = appendSkillExercises(praxis, additions, readSkillSources().flatMap(({ skills }) => skills))
} catch (error) {
  console.error(`Falha ao montar o catálogo com ${manifest}: ${error.message}`)
  process.exit(1)
}

const outDir = resolve(import.meta.dirname, '../public/catalog')
mkdirSync(outDir, { recursive: true })
const json = JSON.stringify({ version: 1, count: items.length, items })
writeFileSync(resolve(outDir, 'exercises.v1.json'), `${json}\n`)

const byGroup = Object.groupBy(items, (item) => item.group)
console.log(`public/catalog/exercises.v1.json: ${items.length} exercícios, ${(json.length / 1024).toFixed(0)} kB`)
console.log(`  Praxis: ${praxis.length}, acréscimos da árvore: ${items.length - praxis.length}`)
for (const [group, list] of Object.entries(byGroup)) console.log(`  ${group}: ${list.length}`)
console.log(`Fora: ${report.excluded.length} (${report.excluded.join('; ')})`)
console.log(`Duplicados com o catálogo: ${report.duplicates.length} (${report.duplicates.join('; ')})`)
