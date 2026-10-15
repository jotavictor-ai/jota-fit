import { useQueries, useQueryClient } from '@tanstack/react-query'
import { nutritionStatsQuery } from '@/features/food/queries'
import { trainingStatsQuery } from '@/features/training/queries'
import { toMillis } from '@/lib/invite-model'
import { sortStudents, studentSummary } from '@/lib/reports/panel'
import { localDateKey } from '@/lib/training/dates'

// Painel: 1 query de coachLinks (useStudents) + stats/training e stats/nutrition de cada aluno ativo, em
// paralelo e do cache primeiro. Nada de varrer sessões. Devolve os cards já na ordem (sumidos primeiro).
export function useStudentPanel(links, today) {
  const queryClient = useQueryClient()
  const active = links.filter((link) => link.status === 'active')
  return useQueries({
    queries: active.flatMap((link) => [trainingStatsQuery(queryClient, link.alunoId), nutritionStatsQuery(queryClient, link.alunoId)]),
    combine: (results) => {
      const cards = active.map((link, index) => {
        const training = results[index * 2]
        const nutrition = results[index * 2 + 1]
        const since = toMillis(link.createdAt)
        return {
          ...studentSummary({
            link,
            sinceDate: since == null ? null : localDateKey(since),
            // Ainda lendo ou sem como ler: desconhecido (não acusa "sumiu" sem saber).
            training: training.isSuccess ? training.data : undefined,
            nutrition: nutrition.isSuccess ? nutrition.data : undefined,
            today,
          }),
          loading: training.isPending || nutrition.isPending,
        }
      })
      return { cards: sortStudents(cards), loading: results.some((result) => result.isPending && result.fetchStatus !== 'idle') }
    },
  })
}
