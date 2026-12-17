import { useQuery } from '@tanstack/react-query'
import { listExplorerStatsSince } from '@/lib/explorer/panelStore'

export const panelKeys = {
  stats: (startDate) => ['explorerStats', startDate],
}

const retryQuery = (failureCount, error) =>
  error?.code !== 'permission-denied' && error?.code !== 'unavailable' && failureCount < 1

export function useExplorerStats(startDate, { enabled = true } = {}) {
  return useQuery({
    queryKey: panelKeys.stats(startDate),
    queryFn: () => listExplorerStatsSince(startDate),
    enabled: Boolean(startDate) && enabled,
    staleTime: 2 * 60_000,
    retry: retryQuery,
  })
}
