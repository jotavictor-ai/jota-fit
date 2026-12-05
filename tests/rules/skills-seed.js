import { readFileSync } from 'node:fs'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { snapshotOf } from '../../src/lib/program/model.js'
import { applyToExerciseStats } from '../../src/lib/training/stats.js'
import { finishPatch, sessionData, sessionExercise, TODAY } from './setup.js'

const { items } = JSON.parse(readFileSync(new URL('../../public/catalog/exercises.v1.json', import.meta.url), 'utf8'))

// Treino fictício para repetir a conferência da sessão, do histórico e da skill no emulador.
export async function seedSkillTraining(db, uid) {
  const sessionId = 'pull-j2'
  const exercises = [
    ['barra-fixa-explosiva', [{ reps: 8, assist: ['medium'] }, { reps: 2 }]],
    ['muscle-up', [{ reps: 4, assist: ['strong'] }, { reps: 3 }]],
    ['hspu-straddle', [{ reps: 3, assist: ['thin'] }]],
  ].map(([exerciseId, rows]) => sessionExercise({
    itemId: exerciseId, exerciseId, ex: snapshotOf(items.find((item) => item.id === exerciseId)),
    target: { sets: rows.length, repMin: 3, repMax: 5, restSec: 60 },
    sets: rows.map((row) => ({ type: 'work', done: true, ...row })),
  }))
  const sets = exercises.flatMap((exercise) => exercise.sets)
  const totals = { volumeKg: 0, sets: sets.length, reps: sets.reduce((sum, row) => sum + row.reps, 0), durationSec: 0 }
  await setDoc(doc(db, 'users', uid, 'sessions', sessionId), sessionData({
    ...finishPatch({ totals, prs: [], muscles: ['upper-back', 'front-deltoids'] }), dayName: 'Teste da árvore', date: TODAY, exercises,
  }))
  for (const { exerciseId, ex, sets } of exercises) {
    const stats = applyToExerciseStats(null, { sessionId, name: ex.name, date: TODAY, sets, tracking: 'reps' })
    await setDoc(doc(db, 'users', uid, 'exerciseStats', exerciseId), { ...stats, updatedAt: serverTimestamp() })
  }
}
