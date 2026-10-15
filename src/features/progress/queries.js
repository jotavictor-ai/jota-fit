import { useBodyStats, useNutritionProfile, useNutritionStats } from '@/features/food/queries'
import { useActiveProgram, useReportsStats, useTrainingStats } from '@/features/training/queries'

// Tudo o que os relatórios leem de uma pessoa: os resumos (treino, relatórios, dieta, peso), a meta e o
// programa ativo. Um documento cada, do cache do aparelho primeiro (o personal lê pelas mesmas regras).
export function useReportData(uid, { enabled = true } = {}) {
  return {
    training: useTrainingStats(uid, { enabled }),
    reports: useReportsStats(uid, { enabled }),
    body: useBodyStats(uid, { enabled }),
    nutrition: useNutritionStats(uid, { enabled }),
    profile: useNutritionProfile(uid, { enabled }),
    program: useActiveProgram(uid, { enabled }),
  }
}
