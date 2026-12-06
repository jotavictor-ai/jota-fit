import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { readPending } from '@/lib/training/pending'
import { warmReportsCache } from '@/lib/training/store'
import { trainingKeys } from './queries'

// Resumos que ficaram pendentes (concluiu sem internet e sem cópia): aplica quando o app abre com rede
// ou quando a rede volta. Na mesma hora, deixa stats/reports no aparelho (editar sem rede precisa dele).
export function usePendingRepair(uid) {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (uid && globalThis.navigator?.onLine !== false) warmReportsCache(uid)
  }, [uid])
  useEffect(() => {
    if (!uid) return undefined
    let running = false
    async function run() {
      if (running || globalThis.navigator?.onLine === false || !readPending(uid).length) return
      running = true
      try {
        const { repairPendingStats } = await import('@/lib/training/service')
        const repaired = await repairPendingStats(uid)
        if (repaired.length) {
          queryClient.invalidateQueries({ queryKey: trainingKeys.stats(uid) })
          queryClient.invalidateQueries({ queryKey: trainingKeys.reports(uid) })
          queryClient.invalidateQueries({ queryKey: ['exerciseStats', uid] })
          queryClient.invalidateQueries({ queryKey: trainingKeys.history(uid) })
        }
      } catch {
        // Se a rede cair, a fila continua no aparelho para a próxima conexão.
      } finally {
        running = false
      }
    }
    run()
    window.addEventListener('online', run)
    return () => window.removeEventListener('online', run)
  }, [uid, queryClient])
}
