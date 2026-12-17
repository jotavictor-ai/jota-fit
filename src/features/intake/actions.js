import { useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { foodKeys } from '@/features/food/queries'
import { explorerKeys } from '@/lib/explorer/queries'
import { saveIntakeQuiz } from '@/lib/explorer/store'
import { recordStartWeight } from '@/lib/intake/service'
import { saveIntakeDoc } from '@/lib/intake/store'
import { settleWrite } from '@/lib/writes'
import { intakeKeys } from './queries'

// Gravar a ficha, o teste de força e o peso de partida. A tela muda na hora (cache do React Query); a gravação
// segue para o Firestore e, sem internet, fica na fila do aparelho ('queued'). Recusa do servidor depois do prazo: relê.
// `onSynced`: a gravação que estava na fila chegou ao servidor (a tela troca o "guardado no aparelho").
export function useIntakeActions(uid) {
  const queryClient = useQueryClient()
  return useMemo(() => {
    const intakeKey = intakeKeys.doc(uid)
    const bodyKey = foodKeys.body(uid)
    const explorerKey = explorerKeys.entry(uid)
    return {
      async save(intake, { onSynced } = {}) {
        const commit = saveIntakeDoc(uid, intake)
        commit.then(() => onSynced?.(), () => {})
        const result = await settleWrite(commit, { onLateError: () => queryClient.invalidateQueries({ queryKey: intakeKey }) })
        queryClient.setQueryData(intakeKey, { ...intake, updatedAtMs: Date.now() })
        return result
      },
      // Grava o quiz em users/{uid}/explorer/entrada (sem origem e sem somar explorerStats) e atualiza o cache do mapa.
      async saveQuiz(quiz) {
        const result = await saveIntakeQuiz(uid, quiz, {
          settle: (commit) => settleWrite(commit, { onLateError: () => queryClient.invalidateQueries({ queryKey: explorerKey }) }),
        })
        if (result.entry) {
          queryClient.setQueryData(explorerKey, result.entry)
        }
        return result
      },
      // 'skipped' (já tinha peso hoje) | 'saved' | 'queued'; sem como ler o resumo do peso: lança.
      async recordWeight(weightKg, today, { onSynced } = {}) {
        const { skipped, stats, commit } = await recordStartWeight(uid, weightKg, today)
        if (skipped) return 'skipped'
        queryClient.setQueryData(bodyKey, stats)
        commit.then(() => onSynced?.(), () => {})
        return settleWrite(commit, { onLateError: () => queryClient.invalidateQueries({ queryKey: bodyKey }) })
      },
      // A conta nova já passou pela ficha (respondeu ou deixou para depois): não abre sozinha de novo.
      markSeen() {
        queryClient.setQueryData(['profile', uid], (old) => old && { ...old, isNew: false })
      },
    }
  }, [queryClient, uid])
}
