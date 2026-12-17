// Planos prontos em 4 blocos (Skill, Força, Músculo, Core).
// Todos os exerciseId pertencem a public/catalog/exercises.v1.json (conferidos em plans.test.js).
import { createItem, newId, sanitizeProgram } from '../program/model.js'
import { currentStep } from '../skills/ladder.js'
import { makeSkillBlockItem } from './resolve.js'

const FORCA = { sets: 3, repMin: 5, repMax: 8, restSec: 120 }
const MUSCULO = { sets: 3, repMin: 8, repMax: 12, restSec: 60 }

const lift = (exerciseId, block, overrides = {}) => ({
  exerciseId,
  block,
  ...(block === 'forca' ? FORCA : MUSCULO),
  ...overrides,
})

export const READY_PLANS = [
  {
    id: 'corpo-inteiro-3x',
    daysPerWeek: 3,
    frequencyLabel: '3 dias',
    title: 'Corpo inteiro',
    summary: 'Três treinos completos na semana, alternando empurrar, puxar e pernas.',
    programName: 'Corpo inteiro (3 dias)',
    goal: 'Calistenia e academia em 4 blocos',
    days: [
      {
        id: 'dA',
        name: 'Treino A',
        focus: 'Corpo inteiro · empurrar',
        ladderTrack: 'empurrar-frente',
        fallbackSkillExerciseId: 'push-up',
        items: [
          lift('barbell-bench-press', 'forca'),
          lift('barbell-full-squat', 'forca'),
          lift('cable-seated-row', 'musculo', { restSec: 90 }),
          lift('dumbbell-lateral-raise', 'musculo'),
        ],
      },
      {
        id: 'dB',
        name: 'Treino B',
        focus: 'Corpo inteiro · puxar',
        ladderTrack: 'puxar-vertical',
        fallbackSkillExerciseId: 'pull-up',
        items: [
          lift('barbell-bent-over-row', 'forca'),
          lift('barbell-romanian-deadlift', 'forca'),
          lift('dumbbell-incline-bench-press', 'musculo', { restSec: 90 }),
          lift('lever-lying-leg-curl', 'musculo'),
        ],
      },
      {
        id: 'dC',
        name: 'Treino C',
        focus: 'Corpo inteiro · pernas',
        ladderTrack: 'agachamento',
        fallbackSkillExerciseId: 'agachamento-livre-ou-goblet',
        items: [
          lift('barbell-seated-overhead-press', 'forca'),
          lift('chest-dip', 'forca'),
          lift('cable-pulldown', 'musculo', { restSec: 90 }),
          lift('sled-45-leg-press', 'musculo', { restSec: 90 }),
        ],
      },
    ],
  },
  {
    id: 'superior-inferior-4x',
    daysPerWeek: 4,
    frequencyLabel: '4 dias',
    title: 'Superior e inferior',
    summary: 'Dois dias de superiores e dois de pernas, equilibrando skills e academia.',
    programName: 'Superior e inferior (4 dias)',
    goal: 'Calistenia e academia em 4 blocos',
    days: [
      {
        id: 'dA',
        name: 'Superior A',
        focus: 'Empurrar e costas',
        ladderTrack: 'empurrar-cima',
        fallbackSkillExerciseId: 'push-up',
        items: [
          lift('barbell-bench-press', 'forca'),
          lift('barbell-bent-over-row', 'forca'),
          lift('dumbbell-lateral-raise', 'musculo'),
          lift('cable-pushdown-with-rope-attachment', 'musculo'),
        ],
      },
      {
        id: 'dB',
        name: 'Inferior A',
        focus: 'Quadríceps e glúteos',
        split: 'legs',
        ladderTrack: 'agachamento',
        fallbackSkillExerciseId: 'agachamento-livre-ou-goblet',
        items: [
          lift('barbell-full-squat', 'forca'),
          lift('barbell-romanian-deadlift', 'forca'),
          lift('lever-leg-extension', 'musculo'),
          lift('lever-standing-calf-raise', 'musculo'),
        ],
      },
      {
        id: 'dC',
        name: 'Superior B',
        focus: 'Puxar e ombros',
        ladderTrack: 'puxar-vertical',
        fallbackSkillExerciseId: 'pull-up',
        items: [
          lift('barbell-seated-overhead-press', 'forca'),
          lift('chest-dip', 'forca'),
          lift('cable-seated-row', 'musculo', { restSec: 90 }),
          lift('dumbbell-biceps-curl', 'musculo'),
        ],
      },
      {
        id: 'dD',
        name: 'Inferior B',
        focus: 'Posterior e pernas',
        split: 'legs',
        ladderTrack: 'agachamento',
        fallbackSkillExerciseId: 'agachamento-livre-ou-goblet',
        items: [
          lift('barbell-deadlift', 'forca', { restSec: 150 }),
          lift('dumbbell-single-leg-split-squat', 'forca', { restSec: 90 }),
          lift('lever-seated-leg-curl', 'musculo'),
          lift('sled-45-leg-press', 'musculo', { restSec: 90 }),
        ],
      },
    ],
  },
  {
    id: 'ppl-5-6x',
    daysPerWeek: 5,
    frequencyLabel: '5 a 6 dias',
    title: 'Push, Pull e Pernas',
    summary: 'Cinco dias na sequência; se treinar seis vezes, o sexto repete o ciclo.',
    programName: 'Push, Pull e Pernas',
    goal: 'Ciclo Push, Pull e Pernas em 4 blocos',
    days: [
      {
        id: 'dA',
        name: 'Push A',
        focus: 'Empurrar para cima, peito e ombro',
        split: 'push',
        ladderTrack: 'empurrar-cima',
        fallbackSkillExerciseId: 'push-up',
        items: [
          lift('barbell-bench-press', 'forca'),
          lift('chest-dip', 'forca'),
          lift('dumbbell-lateral-raise', 'musculo'),
          lift('cable-pushdown-with-rope-attachment', 'musculo'),
        ],
      },
      {
        id: 'dB',
        name: 'Pull A',
        focus: 'Puxar na vertical, costas e bíceps',
        split: 'pull',
        ladderTrack: 'puxar-vertical',
        fallbackSkillExerciseId: 'pull-up',
        items: [
          lift('barbell-bent-over-row', 'forca'),
          lift('chin-up', 'forca'),
          lift('cable-seated-row', 'musculo', { restSec: 90 }),
          lift('dumbbell-biceps-curl', 'musculo'),
        ],
      },
      {
        id: 'dC',
        name: 'Pernas',
        focus: 'Quadríceps, posterior e glúteos',
        split: 'legs',
        ladderTrack: 'agachamento',
        fallbackSkillExerciseId: 'agachamento-livre-ou-goblet',
        items: [
          lift('barbell-full-squat', 'forca'),
          lift('barbell-romanian-deadlift', 'forca'),
          lift('lever-leg-extension', 'musculo'),
          lift('lever-lying-leg-curl', 'musculo'),
          lift('lever-standing-calf-raise', 'musculo'),
        ],
      },
      {
        id: 'dD',
        name: 'Push B',
        focus: 'Empurrar para frente, peito e tríceps',
        split: 'push',
        ladderTrack: 'empurrar-frente',
        fallbackSkillExerciseId: 'push-up',
        items: [
          lift('barbell-incline-bench-press', 'forca'),
          lift('barbell-seated-overhead-press', 'forca'),
          lift('lever-seated-fly', 'musculo'),
          lift('cable-overhead-triceps-extension-rope-attachment', 'musculo'),
        ],
      },
      {
        id: 'dE',
        name: 'Pull B',
        focus: 'Puxar na horizontal, costas e ombro',
        split: 'pull',
        ladderTrack: 'puxar-horizontal',
        fallbackSkillExerciseId: 'inverted-row',
        items: [
          lift('dumbbell-one-arm-bent-over-row', 'forca', { restSec: 90 }),
          lift('pull-up', 'forca'),
          lift('cable-pulldown', 'musculo', { restSec: 90 }),
          lift('cable-rear-delt-row-with-rope', 'musculo'),
          lift('dumbbell-hammer-curl', 'musculo'),
        ],
      },
    ],
  },
]

export function getReadyPlan(planId) {
  return READY_PLANS.find((plan) => plan.id === planId) ?? null
}

function fallbackItem(exerciseId, exercisesById, block, makeId) {
  const exercise = exercisesById.get(exerciseId)
  if (!exercise) throw new Error(`Exercício ${exerciseId} não está no catálogo.`)
  return { ...createItem(exercise, () => makeId('i')), block }
}

function resolveTrackItem(trackId, fallbackExerciseId, { skillsCatalog, skillProgress, exercisesById, block, makeId }) {
  const step = skillsCatalog ? currentStep(skillsCatalog, trackId, skillProgress ?? { skills: {} }) : null
  const lastOfTrack = !step && skillsCatalog
    ? skillsCatalog.skills.findLast((skill) => skill.track === trackId && !skill.variantOf)
    : null
  const item = makeSkillBlockItem(step ?? lastOfTrack, exercisesById, block, makeId('i'))
  if (item) return item
  return fallbackItem(fallbackExerciseId, exercisesById, block, makeId)
}

function buildLiftItem(spec, exercisesById, makeId) {
  const exercise = exercisesById.get(spec.exerciseId)
  if (!exercise) throw new Error(`Exercício ${spec.exerciseId} não está no catálogo.`)
  const base = createItem(exercise, () => makeId('i'))
  return {
    ...base,
    sets: spec.sets,
    repMin: spec.repMin,
    repMax: spec.repMax,
    restSec: spec.restSec,
    block: spec.block,
  }
}

export function buildPlanProgram(planId, { exercisesById, skillsCatalog, skillProgress = { skills: {} }, makeId = (prefix) => newId(prefix) }) {
  const plan = getReadyPlan(planId)
  if (!plan) throw new Error(`Plano desconhecido: ${planId}`)
  const days = plan.days.map((day) => {
    const skillItem = resolveTrackItem(day.ladderTrack, day.fallbackSkillExerciseId, {
      skillsCatalog, skillProgress, exercisesById, block: 'skill', makeId,
    })
    const lifts = day.items.map((spec) => buildLiftItem(spec, exercisesById, makeId))
    const coreItem = resolveTrackItem('core', 'prancha', {
      skillsCatalog, skillProgress, exercisesById, block: 'core', makeId,
    })
    return {
      id: day.id,
      name: day.name,
      focus: day.focus,
      ...(day.split && { split: day.split }),
      ladderTrack: day.ladderTrack,
      items: [skillItem, ...lifts, coreItem],
    }
  })
  return sanitizeProgram({
    name: plan.programName,
    goal: plan.goal,
    plan: plan.id,
    days,
  })
}
