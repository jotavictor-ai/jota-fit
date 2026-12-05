import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'
import { buildSkillsCatalog } from './skills.js'

const exercicios = new Set(['remada'])
const trilha = parse(`
id: inicio
name: Início
short: Início
description: Primeiras puxadas.
order: 1
icon: puxada
tone: 41 92% 58%
group: pull
`)
const degrau = parse(`
name: Remada
tier: 1
source: pesquisa
prereqs: []
kind: reps
target: { sets: 1, value: 5 }
criterion: 5 repetições
cues: [Estique os braços., Mantenha o corpo reto., Puxe até a barra.]
commonErrors: [Soltar o quadril., Encolher o pescoço.]
progressions: [{ exercise: remada }]
muscles: { primary: [upper-back], secondary: [biceps] }
`)

const skill = (id, yaml = '{}') => ({ ...degrau, id, ...parse(yaml) })
const fonte = (skills, yaml = '{}') => {
  const track = { ...trilha, ...parse(yaml) }
  return { file: `${track.id}.yaml`, track, skills }
}
const montar = (...fontes) => buildSkillsCatalog(fontes, exercicios)

describe('grafo v2 a partir de YAML', () => {
  test('publica os metadados e aceita pré-requisito de outra trilha no mesmo nível', () => {
    const outra = fonte([skill('variante', `prereqs: [base]
variantOf: base
techCheck: [Cotovelos juntos.]
joaoRef: Relato pessoal.
consequence: true`)], 'id: outra\norder: 2\ngroup: push-pull')
    const { catalog, problems } = montar(outra, fonte([skill('base', 'entry: true\nfoundation: true\nboss: true')], 'focus: true'))
    expect(problems).toEqual([])
    expect(catalog.version).toBe(2)
    expect(catalog.tracks[0]).toMatchObject({ group: 'pull', focus: true })
    expect(catalog.skills[0]).toMatchObject({ entry: true, foundation: true, boss: true, source: 'pesquisa', media: { loop: null, poster: null } })
    expect(catalog.skills[1]).toMatchObject({ variantOf: 'base', techCheck: ['Cotovelos juntos.'], consequence: true, joaoRef: 'Relato pessoal.' })
  })

  test('recusa o id de skill duplicado entre arquivos', () => {
    const { problems } = montar(fonte([skill('base')]), fonte([skill('base')], 'id: outra\norder: 2'))
    expect(problems.join('\n')).toMatch(/outra\.yaml: base: .*repetid/)
  })

  test('recusa um pré-requisito ausente', () => {
    expect(montar(fonte([skill('base', 'prereqs: [ausente]')])).problems)
      .toContain('inicio.yaml: base: pré-requisito "ausente" não existe')
  })

  test('recusa um ciclo entre trilhas e indica onde ele começa', () => {
    const { problems } = montar(fonte([skill('a', 'prereqs: [b]')]), fonte([skill('b', 'prereqs: [a]')], 'id: outra\norder: 2'))
    expect(problems.join('\n')).toMatch(/inicio\.yaml: a: ciclo .*a → b → a/)
  })

  test('recusa nível menor que o do pré-requisito', () => {
    const { problems } = montar(fonte([skill('base', 'tier: 2'), skill('degrau', 'prereqs: [base]')]))
    expect(problems.join('\n')).toMatch(/inicio\.yaml: degrau: pré-requisito "base".*mais difícil/)
  })

  test('recusa variantOf que aponta para id ausente', () => {
    expect(montar(fonte([skill('variante', 'variantOf: ausente')])).problems.join('\n'))
      .toMatch(/inicio\.yaml: variante: .*variantOf.*ausente.*não existe/)
  })

  test('recusa uma variante como pré-requisito de outra trilha', () => {
    const origem = fonte([skill('base'), skill('variante', 'variantOf: base\nprereqs: [base]')])
    const destino = fonte([skill('degrau', 'prereqs: [variante]')], 'id: outra\norder: 2')
    expect(montar(origem, destino).problems.join('\n')).toMatch(/outra\.yaml: degrau: .*variante.*pré-requisito/)
  })

  test('recusa grupo fora do vocabulário', () => {
    expect(montar(fonte([skill('base')], 'group: costas')).problems.join('\n')).toMatch(/inicio\.yaml: inicio: .*grupo/)
  })

  test('recusa origem fora do vocabulário', () => {
    expect(montar(fonte([skill('base', 'source: copia')])).problems.join('\n')).toMatch(/inicio\.yaml: base: .*origem/)
  })

  test.each(['[]', '[a, b, c, d, e, f, g]', 'texto', "['  ']", '[3]'])('recusa techCheck inválido (%s)', (check) => {
    expect(montar(fonte([skill('base', `techCheck: ${check}`)])).problems.join('\n')).toMatch(/inicio\.yaml: base: .*techCheck/)
  })

  test('recusa exercício de progressão fora do catálogo', () => {
    expect(montar(fonte([skill('base', 'progressions: [{ exercise: ausente }]')])).problems)
      .toContain('inicio.yaml: base: exercício "ausente" não existe no catálogo de exercícios')
  })
})
