import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'
import { ROOT, readSkillSources } from '../../../scripts/skills-sources.mjs'
import { appendSkillExercises } from './skill-exercises.js'

const base = [{ id: 'flexao', name: 'Flexão' }]
const nodes = [{
  id: 'apoio',
  name: 'Support hold',
  namePt: 'Apoio na paralela',
  kind: 'hold',
  cues: ['Apoie as mãos nas barras.', 'Estique os braços.', 'Mantenha os ombros baixos.'],
  muscles: { primary: ['triceps'], secondary: ['chest'] },
}]
const apoio = { id: 'apoio', equipment: 'Paralelas' }
const gerar = (locais) => appendSkillExercises(base, locais, nodes)

describe('acréscimos da árvore ao catálogo de exercícios', () => {
  test('mantém cada item e a ordem da base e monta o novo exercício com o vocabulário do mapa', () => {
    const items = gerar([apoio])
    expect(items.slice(0, 1)).toEqual(base)
    expect(items[1]).toEqual({
      id: 'apoio', name: 'Apoio na paralela', nameEn: null, aliases: ['Support hold'],
      group: 'Calistenia e skills', primary: ['triceps'], secondary: ['chest'], view: 'posterior', focus: 'upper',
      equipment: 'Paralelas', place: 'ambos', tracking: 'duration', steps: nodes[0].cues, stepsLang: 'pt',
    })
  })

  test('recusa colisão com a base ou com outra adição', () => {
    expect(() => gerar([{ ...apoio, id: 'flexao' }])).toThrow(/flexao.*repetido/)
    expect(() => gerar([apoio, apoio])).toThrow(/apoio.*repetido/)
  })

  test('recusa referência sem skill e músculo sem região no mapa', () => {
    expect(() => gerar([{ ...apoio, skill: 'inexistente' }])).toThrow(/apoio.*inexistente/)
    expect(() => appendSkillExercises(base, [apoio], [{ ...nodes[0], muscles: { primary: ['joelho'], secondary: [] } }])).toThrow(/apoio.*mapa muscular/)
  })
})

test('os acréscimos publicados correspondem ao manifesto e às execuções atuais', () => {
  const manifest = parse(readFileSync(resolve(ROOT, 'content/exercises/arvore.yaml'), 'utf8'))
  const published = JSON.parse(readFileSync(resolve(ROOT, 'public/catalog/exercises.v1.json'), 'utf8')).items
  const skills = readSkillSources().flatMap((file) => file.skills)
  expect(published.slice(-manifest.length)).toEqual(appendSkillExercises([], manifest, skills))
})
