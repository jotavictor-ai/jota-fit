// Lê as fontes da árvore de skills (content/skills/*.yaml, uma trilha por arquivo) e os ids do catálogo de
// exercícios. Usado por scripts/build-skills.mjs e pelo teste que confere se o JSON publicado está em dia.
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'

export const ROOT = resolve(import.meta.dirname, '..')
export const SOURCES_DIR = resolve(ROOT, 'content/skills')
export const OUTPUT = resolve(ROOT, 'public/catalog/skills.v1.json')
const EXERCISES = resolve(ROOT, 'public/catalog/exercises.v1.json')

export function readSkillSources(dir = SOURCES_DIR) {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.yaml'))
    .sort()
    .map((file) => {
      try {
        const data = parse(readFileSync(resolve(dir, file), 'utf8')) ?? {}
        return { file, track: data.track, skills: data.skills }
      } catch (error) {
        throw new Error(`${file}: não foi possível ler a trilha. ${error.message}`, { cause: error })
      }
    })
}

export function readExerciseIds() {
  const { items } = JSON.parse(readFileSync(EXERCISES, 'utf8'))
  return new Set(items.map((item) => item.id))
}

// Mesmo formato dos outros catálogos: uma linha só (o legível é o YAML).
export function serialize(catalog) {
  return `${JSON.stringify(catalog)}\n`
}
