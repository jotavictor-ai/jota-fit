import { describe, expect, test } from 'vitest'
import {
  addDay,
  blockAt,
  createDay,
  createDraft,
  createItem,
  dayMinutes,
  daySummary,
  defaultsFor,
  duplicateDay,
  formatKg,
  formatScheme,
  formatSeconds,
  groupLabel,
  groupPosition,
  includeExercise,
  isJoinedWithNext,
  isValidVideoUrl,
  joinWithNext,
  moveDay,
  moveItem,
  newId,
  nextDayName,
  pickActive,
  normalizeGroups,
  normalizeVideoUrl,
  playableVideo,
  programProblem,
  removeDay,
  removeItem,
  sameProgram,
  sanitizeItem,
  sanitizeProgram,
  schemeParts,
  snapshotOf,
  splitFromNext,
  videoProblem,
} from './model.js'

const bench = {
  id: 'barbell-bench-press',
  name: 'Supino reto com barra',
  group: 'Peito',
  primary: ['chest'],
  secondary: ['triceps', 'front-deltoids'],
  view: 'anterior',
  focus: 'upper',
  equipment: 'Barra',
  place: 'academia',
  tracking: 'weight_reps',
  aliases: ['supino'],
  steps: ['Deite no banco.'],
  stepsLang: 'pt',
}

const ex = (tracking, extra = {}) => ({ ...snapshotOf(bench), tracking, ...extra })
const item = (id, extra = {}) => ({ id, exerciseId: id, ex: ex('weight_reps'), sets: 3, repMin: 8, repMax: 10, restSec: 60, ...extra })
const ids = (items) => items.map((it) => it.id)
const groups = (items) => items.map((it) => it.groupId ?? '-')

let counter = 0
const seqId = (prefix = 'g') => `${prefix}${++counter}`

describe('esquema compacto', () => {
  test('carga e reps em faixa: "3 × 8–10 · 40 kg"', () => {
    expect(formatScheme(item('a', { loadKg: 40 }))).toBe('3 × 8–10 · 40 kg')
    expect(schemeParts(item('a', { loadKg: 22.5 }))).toEqual({ main: '3 × 8–10', load: '22,5 kg' })
  })

  test('reps fixas e sem carga: "3 × 12"', () => {
    expect(formatScheme(item('a', { ex: ex('reps'), repMin: 12, repMax: 12 }))).toBe('3 × 12')
    expect(formatScheme(item('a', { loadKg: 0 }))).toBe('3 × 8–10')
  })

  test('tempo: "4 × 30 s" e "20 min"', () => {
    expect(formatScheme({ ex: ex('duration'), sets: 4, durationSec: 30, restSec: 30 })).toBe('4 × 30 s')
    expect(formatScheme({ ex: ex('duration'), sets: 1, durationSec: 1200, restSec: 0 })).toBe('20 min')
    expect(formatScheme({ ex: ex('duration'), sets: 3, durationSec: 90, restSec: 0 })).toBe('3 × 1 min 30 s')
  })

  test('distância: "5 km" e "4 × 400 m"', () => {
    expect(formatScheme({ ex: ex('distance'), sets: 1, distanceM: 5000 })).toBe('5 km')
    expect(formatScheme({ ex: ex('distance'), sets: 4, distanceM: 400 })).toBe('4 × 400 m')
    expect(formatScheme({ ex: ex('distance'), sets: 1, distanceM: 1500 })).toBe('1,5 km')
  })

  test('números em PT-BR', () => {
    expect(formatKg(2.5)).toBe('2,5 kg')
    expect(formatSeconds(45)).toBe('45 s')
    expect(formatSeconds(120)).toBe('2 min')
  })
})

describe('duração estimada: séries × (40 s + descanso)', () => {
  test('por repetições', () => {
    // 3 × (40 + 60) + 4 × (40 + 90) = 300 + 520 = 820 s ≈ 14 min
    const day = { items: [item('a'), item('b', { sets: 4, restSec: 90 })] }
    expect(dayMinutes(day)).toBe(14)
  })

  test('tempo usa o próprio tempo da série; distância a ~6 min/km', () => {
    expect(dayMinutes({ items: [{ ex: ex('duration'), sets: 1, durationSec: 1200, restSec: 0 }] })).toBe(20)
    expect(dayMinutes({ items: [{ ex: ex('distance'), sets: 1, distanceM: 5000, restSec: 0 }] })).toBe(30)
  })

  test('dia vazio', () => {
    expect(dayMinutes({ items: [] })).toBe(0)
  })

  test('resumo do dia: exercícios, séries, minutos e músculos sem repetir', () => {
    const back = { ...ex('weight_reps'), primary: ['upper-back'], secondary: ['biceps', 'triceps'] }
    const summary = daySummary({ items: [item('a'), item('b', { ex: back, sets: 4 })] })
    expect(summary).toEqual({
      exercises: 2,
      sets: 7,
      minutes: 12,
      primary: ['chest', 'upper-back'],
      secondary: ['triceps', 'front-deltoids', 'biceps'],
    })
  })
})

describe('bi-set e tri-set', () => {
  test('juntar com o próximo cria o grupo; de novo no fim do grupo vira tri-set', () => {
    let items = [item('a'), item('b'), item('c'), item('d')]
    items = joinWithNext(items, 0, () => 'g1')
    expect(groups(items)).toEqual(['g1', 'g1', '-', '-'])
    expect(isJoinedWithNext(items, 0)).toBe(true)
    expect(groupLabel(2)).toBe('BI-SET')
    items = joinWithNext(items, 1, () => 'g2')
    expect(groups(items)).toEqual(['g1', 'g1', 'g1', '-'])
    expect(groupLabel(3)).toBe('TRI-SET')
    expect(groupLabel(4)).toBe('CIRCUITO')
  })

  test('juntar dois grupos vira um grupo só', () => {
    let items = [item('a', { groupId: 'x' }), item('b', { groupId: 'x' }), item('c', { groupId: 'y' }), item('d', { groupId: 'y' })]
    items = joinWithNext(items, 1)
    expect(groups(items)).toEqual(['x', 'x', 'x', 'x'])
  })

  test('juntar no último item ou já junto não muda nada', () => {
    const items = [item('a', { groupId: 'x' }), item('b', { groupId: 'x' })]
    expect(joinWithNext(items, 1)).toBe(items)
    expect(joinWithNext(items, 0)).toBe(items)
  })

  test('separar desfaz o bi-set; separar no meio do tri-set deixa um bi-set', () => {
    const pair = [item('a', { groupId: 'x' }), item('b', { groupId: 'x' })]
    expect(groups(splitFromNext(pair, 0))).toEqual(['-', '-'])
    const tri = [item('a', { groupId: 'x' }), item('b', { groupId: 'x' }), item('c', { groupId: 'x' })]
    expect(groups(splitFromNext(tri, 1, () => 'y'))).toEqual(['x', 'x', '-'])
    expect(groups(splitFromNext(tri, 0, () => 'y'))).toEqual(['-', 'y', 'y'])
  })

  test('remover mantém os grupos válidos', () => {
    const items = [item('a', { groupId: 'x' }), item('b', { groupId: 'x' }), item('c')]
    expect(groups(removeItem(items, 1))).toEqual(['-', '-'])
    const tri = [item('a', { groupId: 'x' }), item('b', { groupId: 'x' }), item('c', { groupId: 'x' })]
    expect(groups(removeItem(tri, 1))).toEqual(['x', 'x'])
  })

  test('normalizar: grupo de um vira solto, grupo partido ganha id novo', () => {
    const items = [item('a', { groupId: 'x' }), item('b'), item('c', { groupId: 'x' }), item('d', { groupId: 'x' })]
    const out = normalizeGroups(items)
    expect(out[0].groupId).toBeUndefined()
    expect(out[2].groupId).toBe('x')
    expect(out[3].groupId).toBe('x')
    const split = normalizeGroups([item('a', { groupId: 'x' }), item('b', { groupId: 'x' }), item('c'), item('d', { groupId: 'x' }), item('e', { groupId: 'x' })])
    expect(split[0].groupId).toBe('x')
    expect(split[3].groupId).not.toBe('x')
    expect(split[3].groupId).toBe(split[4].groupId)
  })

  test('posição na linha ouro', () => {
    const items = [item('a'), item('b', { groupId: 'x' }), item('c', { groupId: 'x' }), item('d', { groupId: 'x' })]
    expect([0, 1, 2, 3].map((i) => groupPosition(items, i))).toEqual([null, 'start', 'middle', 'end'])
    expect(blockAt(items, 2)).toEqual([1, 3])
  })
})

describe('mover exercício', () => {
  test('sobe e desce trocando com o vizinho, sem passar das pontas', () => {
    const items = [item('a'), item('b'), item('c')]
    expect(ids(moveItem(items, 2, -1).items)).toEqual(['a', 'c', 'b'])
    expect(moveItem(items, 2, -1).index).toBe(1)
    expect(ids(moveItem(items, 0, 1).items)).toEqual(['b', 'a', 'c'])
    expect(moveItem(items, 0, -1).items).toBe(items)
    expect(moveItem(items, 2, 1).items).toBe(items)
  })

  test('dentro do bi-set troca a ordem do par', () => {
    const items = [item('a', { groupId: 'x' }), item('b', { groupId: 'x' })]
    const moved = moveItem(items, 1, -1)
    expect(ids(moved.items)).toEqual(['b', 'a'])
    expect(groups(moved.items)).toEqual(['x', 'x'])
  })

  test('item solto pula o bi-set inteiro, sem quebrar o grupo', () => {
    const items = [item('a'), item('b', { groupId: 'x' }), item('c', { groupId: 'x' })]
    const moved = moveItem(items, 0, 1)
    expect(ids(moved.items)).toEqual(['b', 'c', 'a'])
    expect(groups(moved.items)).toEqual(['x', 'x', '-'])
    expect(moved.index).toBe(2)
  })

  test('na borda, o bi-set anda junto', () => {
    const items = [item('a'), item('b', { groupId: 'x' }), item('c', { groupId: 'x' }), item('d')]
    const up = moveItem(items, 1, -1)
    expect(ids(up.items)).toEqual(['b', 'c', 'a', 'd'])
    expect(up.index).toBe(0)
    const down = moveItem(items, 2, 1)
    expect(ids(down.items)).toEqual(['a', 'd', 'b', 'c'])
    expect(down.index).toBe(3)
  })
})

describe('dias', () => {
  test('nome do próximo dia: primeira letra livre', () => {
    expect(nextDayName([])).toBe('Treino A')
    expect(nextDayName([{ name: 'Treino A' }, { name: 'Treino C' }])).toBe('Treino B')
    expect(nextDayName([{ name: 'Pernas' }])).toBe('Treino A')
  })

  test('adicionar, mover e excluir', () => {
    let days = [createDay([], () => 'd1')]
    days = addDay(days, () => 'd2')
    expect(days.map((day) => day.name)).toEqual(['Treino A', 'Treino B'])
    days = moveDay(days, 1, -1)
    expect(days.map((day) => day.id)).toEqual(['d2', 'd1'])
    expect(moveDay(days, 0, -1)).toBe(days)
    expect(removeDay(days, 0).map((day) => day.id)).toEqual(['d1'])
  })

  test('no máximo 14 dias', () => {
    let days = []
    for (let i = 0; i < 20; i += 1) days = addDay(days)
    expect(days).toHaveLength(14)
    expect(duplicateDay(days, 0)).toBe(days)
  })

  test('duplicar copia logo depois, com ids novos e o bi-set preservado', () => {
    counter = 0
    const day = { id: 'd1', name: 'Treino A', focus: 'Peito', items: [item('a', { groupId: 'x' }), item('b', { groupId: 'x' }), item('c')] }
    const days = duplicateDay([day, { id: 'd2', name: 'Treino B', focus: '', items: [] }], 0, seqId)
    expect(days.map((d) => d.name)).toEqual(['Treino A', 'Treino A (cópia)', 'Treino B'])
    const copy = days[1]
    expect(copy.id).not.toBe('d1')
    expect(copy.focus).toBe('Peito')
    expect(copy.items.map((it) => it.exerciseId)).toEqual(['a', 'b', 'c'])
    expect(new Set([...day.items, ...copy.items].map((it) => it.id)).size).toBe(6)
    expect(copy.items[0].groupId).toBe(copy.items[1].groupId)
    expect(copy.items[0].groupId).not.toBe('x')
    expect(copy.items[2].groupId).toBeUndefined()
    expect(days[0]).toBe(day)
  })
})

describe('itens', () => {
  test('adicionar: snapshot do exercício e esquema padrão pelo tipo de registro', () => {
    const added = createItem(bench, () => 'i1')
    expect(added).toEqual({
      id: 'i1',
      exerciseId: 'barbell-bench-press',
      ex: {
        name: 'Supino reto com barra',
        group: 'Peito',
        primary: ['chest'],
        secondary: ['triceps', 'front-deltoids'],
        view: 'anterior',
        focus: 'upper',
        equipment: 'Barra',
        tracking: 'weight_reps',
      },
      sets: 3,
      repMin: 8,
      repMax: 12,
      restSec: 90,
    })
    expect(defaultsFor({ tracking: 'duration', group: 'Cardio' })).toEqual({ sets: 1, durationSec: 1200, restSec: 0 })
    expect(defaultsFor({ tracking: 'duration', group: 'Abdômen' })).toEqual({ sets: 3, durationSec: 30, restSec: 60 })
    expect(defaultsFor({ tracking: 'reps' })).toMatchObject({ repMin: 10, repMax: 12 })
  })

  test('exercício próprio leva os passos no snapshot', () => {
    const own = { ...bench, id: 'abc', custom: true, steps: ['Passo 1'] }
    expect(snapshotOf(own)).toMatchObject({ custom: true, steps: ['Passo 1'] })
    expect(snapshotOf(bench).steps).toBeUndefined()
  })

  test('sanitizar: números no intervalo, faixa em ordem, só campos do registro, nada undefined', () => {
    const clean = sanitizeItem({
      ...item('a'),
      sets: 99,
      repMin: 12,
      repMax: '8',
      loadKg: '22,5',
      durationSec: 30,
      note: '  descer   devagar ',
      videoUrl: 'youtu.be/abc',
      extra: undefined,
    })
    expect(clean).toEqual({
      id: 'a',
      exerciseId: 'a',
      ex: item('a').ex,
      sets: 20,
      repMin: 8,
      repMax: 12,
      restSec: 60,
      loadKg: 22.5,
      note: 'descer devagar',
      videoUrl: 'https://youtu.be/abc',
    })
    const timed = sanitizeItem({ ...item('a', { ex: ex('duration') }), durationSec: 2, loadKg: '' })
    expect(timed.durationSec).toBe(5)
    expect(timed.repMin).toBeUndefined()
    expect('loadKg' in timed).toBe(false)
  })
})

describe('adicionar ao treino pela skill', () => {
  const pull = { ...bench, id: 'pull-up', name: 'Barra fixa', tracking: 'reps' }
  const days = [
    { id: 'dA', name: 'Treino A', focus: '', items: [item('a')] },
    { id: 'dB', name: 'Treino B', focus: '', items: [item('pull-up')] },
  ]

  test('entra no fim do dia escolhido, com o esquema padrão; os outros dias não mudam', () => {
    const out = includeExercise(days, pull, 'dA', (prefix) => `${prefix}9`)
    expect(out.result).toBe('added')
    expect(out.dayId).toBe('dA')
    expect(ids(out.days[0].items)).toEqual(['a', 'i9'])
    expect(out.days[0].items[1]).toMatchObject({ exerciseId: 'pull-up', sets: 3, repMin: 10, repMax: 12 })
    expect(out.days[1]).toBe(days[1])
  })

  test('dia que já tem o exercício não repete; dia cheio não recebe; dia desconhecido vira o primeiro', () => {
    expect(includeExercise(days, pull, 'dB').result).toBe('already')
    const full = [{ id: 'dA', name: 'Treino A', focus: '', items: Array.from({ length: 30 }, (_, index) => item(`x${index}`)) }]
    expect(includeExercise(full, pull, 'dA').result).toBe('full')
    expect(includeExercise(days, pull, 'sumiu').dayId).toBe('dA')
  })

  test('programa sem dia: cria o Treino A com o exercício', () => {
    const out = includeExercise([], pull, null, (prefix) => `${prefix}1`)
    expect(out.days).toHaveLength(1)
    expect(out.days[0]).toMatchObject({ id: 'd1', name: 'Treino A' })
    expect(ids(out.days[0].items)).toEqual(['i1'])
  })
})

describe('link de vídeo', () => {
  test('aceita só https de YouTube e Instagram', () => {
    expect(isValidVideoUrl('https://www.youtube.com/watch?v=abc')).toBe(true)
    expect(isValidVideoUrl('https://youtu.be/abc')).toBe(true)
    expect(isValidVideoUrl('https://m.youtube.com/shorts/abc')).toBe(true)
    expect(isValidVideoUrl('https://www.instagram.com/reel/xyz/')).toBe(true)
    expect(isValidVideoUrl('http://youtu.be/abc')).toBe(false)
    expect(isValidVideoUrl('https://youtube.com.evil.com/x')).toBe(false)
    expect(isValidVideoUrl('https://evil.com/youtube.com/')).toBe(false)
    expect(isValidVideoUrl('javascript:alert(1)')).toBe(false)
    expect(isValidVideoUrl('https://youtu.be/a b')).toBe(false)
    expect(isValidVideoUrl('https://youtu.be')).toBe(false)
    expect(isValidVideoUrl(null)).toBe(false)
  })

  test('normaliza o que a pessoa cola', () => {
    expect(normalizeVideoUrl(' youtu.be/abc ')).toBe('https://youtu.be/abc')
    expect(normalizeVideoUrl('http://YouTube.com/watch?v=x')).toBe('https://youtube.com/watch?v=x')
    expect(normalizeVideoUrl('http://evil.com/x')).toBe('http://evil.com/x')
    expect(normalizeVideoUrl('')).toBe('')
  })

  test('mensagem de erro em PT-BR só quando o link não serve', () => {
    expect(videoProblem('')).toBeNull()
    expect(videoProblem('youtu.be/abc')).toBeNull()
    expect(videoProblem('https://vimeo.com/1')).toMatch(/YouTube ou do Instagram/)
  })

  test('só abre link que está no espelho validado pelas regras', () => {
    const url = 'https://youtu.be/abc'
    expect(playableVideo({ videoUrl: url }, { videoUrls: [url] })).toBe(url)
    expect(playableVideo({ videoUrl: url }, { videoUrls: [] })).toBeNull()
    expect(playableVideo({ videoUrl: 'https://evil.com/x' }, { videoUrls: ['https://evil.com/x'] })).toBeNull()
  })
})

describe('programa', () => {
  test('rascunho começa com o Treino A vazio', () => {
    const draft = createDraft()
    expect(draft.name).toBe('')
    expect(draft.days).toHaveLength(1)
    expect(draft.days[0].name).toBe('Treino A')
  })

  test('sanitizar gera o espelho videoUrls sem repetir e limpa textos', () => {
    const url = 'https://youtu.be/abc'
    const clean = sanitizeProgram({
      name: '  Força  A ',
      goal: '',
      days: [
        { id: 'd1', name: ' Treino A ', focus: ' Peito ', items: [item('a', { videoUrl: url }), item('b', { videoUrl: url })] },
        { id: 'd2', name: 'Treino B', focus: '', items: [item('c', { groupId: 'solo' })] },
      ],
    })
    expect(clean.name).toBe('Força A')
    expect(clean.goal).toBeNull()
    expect(clean.days[0]).toMatchObject({ name: 'Treino A', focus: 'Peito' })
    expect(clean.days[1].items[0].groupId).toBeUndefined()
    expect(clean.videoUrls).toEqual([url])
  })

  test('problemas que impedem salvar', () => {
    const ok = { name: 'Força', goal: '', days: [{ id: 'd1', name: 'Treino A', focus: '', items: [item('a')] }] }
    expect(programProblem(ok)).toBeNull()
    expect(programProblem({ ...ok, name: '  ' })).toMatch(/nome ao programa/)
    expect(programProblem({ ...ok, name: 'x'.repeat(81) })).toMatch(/80/)
    expect(programProblem({ ...ok, days: [{ ...ok.days[0], name: '' }] })).toMatch(/nome/)
    expect(programProblem({ ...ok, days: [{ ...ok.days[0], items: [item('a', { videoUrl: 'https://vimeo.com/1' })] }] })).toMatch(/YouTube/)
  })

  test('igualdade ignora espaços e campos vazios (estado "Salvo")', () => {
    const a = { name: 'Força', goal: '', days: [{ id: 'd1', name: 'Treino A', focus: '', items: [item('a')] }] }
    const b = { name: 'Força ', goal: null, days: [{ id: 'd1', name: 'Treino A', focus: ' ', items: [{ ...item('a'), note: '' }] }] }
    expect(sameProgram(a, b)).toBe(true)
    expect(sameProgram(a, { ...a, name: 'Outro' })).toBe(false)
  })

  test('no máximo 100 links de vídeo por programa (o mesmo limite das regras)', () => {
    const items = Array.from({ length: 101 }, (_, i) => item(`i${i}`, { videoUrl: `https://youtu.be/v${i}` }))
    const days = [{ id: 'd1', name: 'Treino A', focus: '', items: items.slice(0, 30) }]
    for (let d = 1; d < 4; d += 1) days.push({ id: `d${d + 1}`, name: `Treino ${d}`, focus: '', items: items.slice(d * 30, Math.min(100, d * 30 + 30)) })
    expect(programProblem({ name: 'Força', goal: '', days })).toBeNull()
    days.push({ id: 'd9', name: 'Treino E', focus: '', items: items.slice(100) })
    expect(programProblem({ name: 'Força', goal: '', days })).toMatch(/100 links/)
  })

  test('mais de um programa ativo: vale o editado por último (gravação pendente é a mais nova)', () => {
    const at = (ms) => ({ toMillis: () => ms })
    expect(pickActive([])).toBeNull()
    expect(pickActive([{ id: 'a', updatedAt: at(1) }, { id: 'b', updatedAt: at(5) }, { id: 'c', updatedAt: at(3) }]).id).toBe('b')
    expect(pickActive([{ id: 'a', updatedAt: at(9) }, { id: 'pendente', updatedAt: null }]).id).toBe('pendente')
  })

  test('ids aleatórios com prefixo', () => {
    const id = newId('d')
    expect(id).toMatch(/^d[0-9a-f]{12}$/)
    expect(newId('d')).not.toBe(id)
  })

  test('sanitizar preserva block válido e plan válido, e omite valores inválidos ou vazios', () => {
    const cleanItem = sanitizeItem({ ...item('a'), block: 'forca' })
    expect(cleanItem.block).toBe('forca')
    expect('block' in sanitizeItem({ ...item('a'), block: 'cardio' })).toBe(false)
    expect('block' in sanitizeItem(item('a'))).toBe(false)

    const cleanProgram = sanitizeProgram({
      name: 'Corpo inteiro',
      goal: '',
      plan: 'corpo-inteiro-3x',
      days: [{ id: 'd1', name: 'Treino A', focus: '', ladderTrack: 'empurrar-frente', items: [item('a', { block: 'skill' })] }],
    })
    expect(cleanProgram.plan).toBe('corpo-inteiro-3x')
    expect(cleanProgram.days[0].ladderTrack).toBe('empurrar-frente')
    expect(cleanProgram.days[0].items[0].block).toBe('skill')

    const legacyProgram = sanitizeProgram({
      name: 'Antigo',
      goal: '',
      plan: '   ',
      days: [{ id: 'd1', name: 'Treino A', focus: '', items: [item('a')] }],
    })
    expect('plan' in legacyProgram).toBe(false)
    expect('block' in legacyProgram.days[0].items[0]).toBe(false)
  })
})
