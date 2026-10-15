#!/usr/bin/env node
// Gera public/catalog/foods.v1.json a partir do seed BR da Praxis (api/nutritionSeedBr.js, todos os itens)
// e, se existir, do export dos alimentos do João (.agent-context/data/praxis-foods.json; fase 6).
// Só leitura da Praxis. Apelidos curtos em src/lib/food/aliases.js.
//
// Uso: node scripts/build-food-catalog.mjs <caminho/nutritionSeedBr.js> [caminho/praxis-foods.json]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildFoodCatalog } from '../src/lib/food/catalog-build.js'

const [seedPath, extraPath] = process.argv.slice(2)
if (!seedPath) {
  console.error('uso: node scripts/build-food-catalog.mjs <caminho/nutritionSeedBr.js> [caminho/praxis-foods.json]')
  process.exit(1)
}

const { BR_SEED_FOODS } = await import(pathToFileURL(resolve(seedPath)).href)
if (!Array.isArray(BR_SEED_FOODS) || !BR_SEED_FOODS.length) {
  console.error('Erro: o seed não exporta BR_SEED_FOODS.')
  process.exit(1)
}

let extra = []
if (extraPath && existsSync(resolve(extraPath))) {
  extra = JSON.parse(readFileSync(resolve(extraPath), 'utf8'))
  if (!Array.isArray(extra)) {
    console.error('Erro: os alimentos extras precisam ser uma lista.')
    process.exit(1)
  }
}

const { items, report } = buildFoodCatalog([...BR_SEED_FOODS, ...extra])
if (report.orphanAliases.length) {
  console.error(`Erro: apelidos para ids que não existem: ${report.orphanAliases.join(', ')}`)
  process.exit(1)
}

const outDir = resolve(import.meta.dirname, '../public/catalog')
mkdirSync(outDir, { recursive: true })
const json = JSON.stringify({ version: 1, count: items.length, items })
writeFileSync(resolve(outDir, 'foods.v1.json'), `${json}\n`)

console.log(`public/catalog/foods.v1.json: ${items.length} alimentos (${BR_SEED_FOODS.length} do seed, ${extra.length} extras), ${(json.length / 1024).toFixed(1)} kB`)
if (report.skipped.length) console.log(`Fora (sem id/nome ou repetidos): ${report.skipped.join('; ')}`)
