import { expect, test } from 'vitest'
import { skillStory, workoutStory } from './storyData'

const skill = { id: 'esquadro', name: 'Esquadro', xp: 20, kind: 'hold', target: { sets: 1, value: 10 } }
const date = '2026-10-02'
const entry = { status: 'conquistada', achievedAt: date, best: { sets: 2, value: 12 }, note: 'Observação pessoal' }
const track = { short: 'Core' }
const coach = { coachSince: '2026-10-01' }

test('a conquista leva só a marca, a data e os dados públicos do degrau para a imagem', () => {
  expect(skillStory(skill, entry, {}, track)).toEqual({
    label: 'Skill conquistada', title: 'Esquadro', date: '2 de outubro de 2026',
    main: { label: 'Melhor marca', value: '2 × 12 s' },
    rows: [{ label: 'XP confirmados', value: '20 XP' }, { label: 'Trilha', value: 'Core' }],
    filename: 'jota-fit-esquadro.png',
  })
  expect(skillStory(skill, { status: 'em_progresso' }, {}, track)).toBeNull()
})

test('a apresentação antiga sem marca usa o critério e separa XP pendente de confirmado', () => {
  const story = skillStory(skill, { ...entry, best: null }, coach, track)
  expect(story.main).toEqual({ label: 'Critério do degrau', value: '10 s' })
  expect(story.rows[0]).toEqual({ label: 'XP em validação', value: '20 XP' })
  expect(skillStory(skill, { status: 'aguardando_tecnica' }, coach, track)).toBeNull()
})

test('uma técnica assinada usa a marca e a assistência conferidas pelo personal', () => {
  const signed = { ...entry, status: 'aguardando_tecnica', validatedBy: { technique: { value: 14, assist: ['medium'] } } }
  const story = skillStory(skill, signed, coach, track)
  expect(story.main).toEqual({ label: 'Marca validada', value: '14 s' })
  expect(story.rows[0].label).toBe('XP confirmados')
  expect(story.rows).toContainEqual({ label: 'Elástico', value: 'médio' })
})

test('o resumo concluído compartilha os totais da sessão e a duração efetiva', () => {
  const story = workoutStory({ status: 'done', date, dayName: 'Treino B', durationSec: 2700, totals: { sets: 9, reps: 80, volumeKg: 1600 }, prs: [{}] })
  expect(story).toEqual({
    label: 'Treino concluído', title: 'Treino B', date: '2 de outubro de 2026',
    main: { label: 'Séries feitas', value: '9' },
    rows: [{ label: 'Duração', value: '45 min' }, { label: 'Repetições', value: '80' }, { label: 'Volume', value: '1.600 kg' }, { label: 'Recordes', value: '1' }],
    filename: 'jota-fit-treino-2026-10-02.png',
  })
  expect(workoutStory({ status: 'active' })).toBeNull()
})

test('um treino antigo usa as séries registradas e omite duração desconhecida e métricas vazias', () => {
  const story = workoutStory({ status: 'done', date, dayName: 'Força', exercises: [{ sets: [{ done: true, reps: 8 }, { done: false, reps: 12 }] }] })
  expect(story.main).toEqual({ label: 'Série feita', value: '1' })
  expect(story.rows).toEqual([{ label: 'Repetições', value: '8' }])
})

test('na imagem de um degrau por repetições, a unidade acompanha a marca de várias séries', () => {
  const story = skillStory({ ...skill, kind: 'reps' }, entry, {}, track)
  expect(story.main).toEqual({ label: 'Melhor marca em repetições', value: '2 × 12' })
})
