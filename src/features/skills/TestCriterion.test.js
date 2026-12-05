import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import catalog from '../../../public/catalog/skills.v1.json'
import { ExerciseHistory } from '@/features/training/ExerciseHistory'
import { useExerciseStats } from '@/features/training/queries'
import { SetList } from '@/features/training/session/SetList'
import { indexCatalog } from '@/lib/skills/catalog'
import { addAttempt } from '@/lib/skills/model'
import { applyToExerciseStats } from '@/lib/training/stats'
import { AttemptSheet } from './AttemptSheet'
import { TechConfirmation } from './TechChecklist'
import { TestAttemptMarks, TestTrainingSets } from './TestTrainingSets'

vi.mock('@/features/training/queries', () => ({ useExerciseStats: vi.fn() }))

const tree = indexCatalog(catalog)
const date = '2026-12-05'
const render = (Component, props) => renderToStaticMarkup(createElement(Component, props))

test('Pull mostra as séries com e sem elástico na sessão, no histórico e no detalhe', () => {
  const skill = tree.byId.get('barra-explosiva')
  const sets = [{ done: true, type: 'work', reps: 8, assist: ['medium'] }, { done: true, type: 'work', reps: 2 }]
  const stats = applyToExerciseStats(null, { sessionId: 'pull', date, tracking: 'reps', sets })
  vi.mocked(useExerciseStats).mockReturnValue({ data: stats })
  const session = render(SetList, { exercise: { ex: { tracking: 'reps' }, sets }, index: 0 })
  const history = render(ExerciseHistory, { ownerUid: 'aluno', exerciseId: 'barra-fixa-explosiva', tracking: 'reps', mine: true })
  for (const html of [session, history]) {
    expect(html).toContain('8 reps (médio)')
    expect(html).toContain('2 reps')
  }
  const detail = render(TestTrainingSets, { skill, uid: 'aluno', onRegister: vi.fn() })
  expect(useExerciseStats).toHaveBeenCalledWith('aluno', 'barra-fixa-explosiva')
  expect(detail).toContain('Usar 8 reps · elástico médio na tentativa')
  expect(detail).toContain('Usar 2 reps · sem elástico na tentativa')
  const attempts = sets.map(({ reps, assist }) => ({ date, value: reps, sets: 1, assist }))
  const marks = render(TestAttemptMarks, { skill, entry: { attempts } })
  expect(marks).toContain('8 reps · elástico médio')
  expect(marks).toContain('2 reps · sem elástico')
})

test('Testar agora exibe o aviso de consequência e reserva o checklist para uma marca livre elegível', () => {
  const props = { open: true, today: date, testNow: true, initial: { date, value: 3, sets: 1 } }
  const blocked = render(AttemptSheet, { ...props, skill: tree.byId.get('straddle-back-lever') })
  expect(blocked).toContain('Testar agora')
  expect(blocked).toContain('Muita gente destrava esta treinando outras.')
  const skill = tree.byId.get('muscle-up-limpo')
  const free = render(AttemptSheet, { ...props, skill })
  const band = render(AttemptSheet, { ...props, skill, initial: { ...props.initial, assist: ['strong'] } })
  for (const item of skill.techCheck) {
    expect(free).toContain(item)
    expect(band).not.toContain(item)
  }
  expect(band).toContain('faça as séries sem elástico')
})

test('a confirmação posterior recupera os itens da pessoa e exige nova conferência pelo personal', () => {
  const skill = tree.byId.get('muscle-up-limpo')
  const entry = addAttempt(skill, null, { date, value: 3, sets: 1, checked: [1] })
  const own = render(TechConfirmation, { skill, entry, own: true })
  const coach = render(TechConfirmation, { skill, entry, own: false })
  expect(own).toContain('Aguardando confirmação técnica')
  expect(own.match(/checked=""/g)).toHaveLength(1)
  expect(coach).not.toContain('checked=""')
  expect(coach).toMatch(/<button[^>]+disabled=""[^>]*>Validar a técnica e a conquista/)
})
