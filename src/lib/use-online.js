import { useSyncExternalStore } from 'react'
import { onlineManager } from '@tanstack/react-query'

const subscribe = (notify) => onlineManager.subscribe(notify)
const connected = () => onlineManager.isOnline()

export function useOnline() {
  return useSyncExternalStore(subscribe, connected, () => true)
}
