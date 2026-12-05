#!/usr/bin/env node
// Gera public/catalog/skills.v1.json a partir de content/skills/*.yaml (uma trilha por arquivo), conferindo o
// catálogo inteiro antes: ids, pré-requisitos (existem, sem ciclo, nenhum mais difícil que a skill), trilhas que
// começam cedo, exercícios que existem no catálogo, músculos do mapa, XP pelo tier. Com problema, não grava nada.
//
// Uso: npm run skills
import { writeFileSync } from 'node:fs'
import { relative } from 'node:path'
import { buildSkillsCatalog } from '../src/lib/catalog/skills.js'
import { OUTPUT, ROOT, readExerciseIds, readSkillSources, serialize } from './skills-sources.mjs'

const { catalog, problems } = buildSkillsCatalog(readSkillSources(), readExerciseIds())

if (problems.length) {
  console.error(`O catálogo de skills tem ${problems.length} ${problems.length === 1 ? 'problema' : 'problemas'} (nada foi gravado):`)
  for (const problem of problems) console.error(`- ${problem}`)
  process.exit(1)
}

const json = serialize(catalog)
writeFileSync(OUTPUT, json)

console.log(`${relative(ROOT, OUTPUT)}: ${catalog.count} skills em ${catalog.tracks.length} trilhas, ${(json.length / 1024).toFixed(1)} kB`)
for (const track of catalog.tracks) {
  const skills = catalog.skills.filter((skill) => skill.track === track.id)
  const tiers = skills.map((skill) => skill.tier)
  console.log(`  ${track.name}: ${skills.length} (tier ${Math.min(...tiers)} a ${Math.max(...tiers)})`)
}
const review = catalog.skills.filter((skill) => skill.review)
console.log(`Para revisar (review: true): ${review.length}`)
for (const skill of review) console.log(`  ${skill.id}: ${skill.reviewNote}`)
