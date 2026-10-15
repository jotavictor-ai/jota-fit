import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { readPending } from '@/lib/training/pending'
import { repairPendingStats } from '@/lib/training/service'
import { trainingKeys } from './queries'

// Resumos que ficaram pendentes (concluiu sem internet e sem cópia): aplica quando o app abre com rede
// ou quando a rede volta.
export function usePendingRepair(uid) {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!uid) return undefined
    let running = false
    async function run() {
      if (running || globalThis.navigator?.onLine === false || !readPending(uid).length) return
      running = true
      try {
        const repaired = await repairPendingStats(uid)
        if (repaired.length) {
          queryClient.invalidateQueries({ queryKey: trainingKeys.stats(uid) })
          queryClient.invalidateQueries({ queryKey: ['exerciseStats', uid] })
          queryClient.invalidateQueries({ queryKey: trainingKeys.history(uid) })
        }
      } finally {
        running = false
      }
    }
    run()
    window.addEventListener('online', run)
    return () => window.removeEventListener('online', run)
  }, [uid, queryClient])
}
