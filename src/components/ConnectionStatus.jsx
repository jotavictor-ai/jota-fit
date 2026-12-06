import { useEffect, useState, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { enableNetwork, waitForPendingWrites } from 'firebase/firestore'
import { CloudOff, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { db } from '@/lib/firebase'
import { getQueuedWriteCount, subscribeQueuedWrites } from '@/lib/writes'

export function ConnectionBanner({ online, queued, syncing, error, onSync }) {
  if (online && queued === 0 && !error) return null
  return <div role="status" className="jf-surface mb-4 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm">
    <CloudOff aria-hidden="true" className="size-5 shrink-0 text-primary" />
    <div className="min-w-0 flex-1">
      {!online && <p className="font-semibold">Sem conexão</p>}
      {queued > 0 && <p>{queued} {queued === 1 ? 'alteração aguardando sincronização' : 'alterações aguardando sincronização'}</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
    {queued > 0 && <Button type="button" variant="secondary" size="sm" disabled={!online || syncing} onClick={onSync}>
      <RefreshCw aria-hidden="true" className={syncing ? 'jf-spin' : ''} />
      {syncing ? 'Sincronizando' : 'Sincronizar agora'}
    </Button>}
  </div>
}

export function ConnectionStatus() {
  const queryClient = useQueryClient()
  const queued = useSyncExternalStore(subscribeQueuedWrites, getQueuedWriteCount, () => 0)
  const [online, setOnline] = useState(() => globalThis.navigator?.onLine !== false)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const update = () => setOnline(globalThis.navigator.onLine)
    globalThis.addEventListener('online', update)
    globalThis.addEventListener('offline', update)
    return () => {
      globalThis.removeEventListener('online', update)
      globalThis.removeEventListener('offline', update)
    }
  }, [])

  async function sync() {
    setError(null)
    setSyncing(true)
    try {
      await enableNetwork(db)
      await waitForPendingWrites(db)
      await queryClient.invalidateQueries()
    } catch {
      setError('Não foi possível sincronizar agora. Tente novamente quando houver sinal.')
    } finally {
      setSyncing(false)
    }
  }

  return <ConnectionBanner online={online} queued={queued} syncing={syncing} error={error} onSync={sync} />
}
