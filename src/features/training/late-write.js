import { errorMessage } from '@/lib/errors'
import { removePending } from '@/lib/training/pending'
import { trainingKeys } from './queries'

// Uma recusa do servidor depois do prazo precisa corrigir o cache que já foi mostrado ao aluno.
export function reconcileLateSessionWrite({ queryClient, uid, sessionId, operation, before, previous, optimistic, error }) {
  const activeKey = trainingKeys.activeSession(uid)
  if (operation === 'start' && queryClient.getQueryData(activeKey)?.id === sessionId) {
    queryClient.setQueryData(activeKey, null)
    queryClient.invalidateQueries({ queryKey: activeKey })
  }
  if (operation !== 'start') {
    if (operation === 'finish') removePending(uid, [sessionId])
    const sessionKey = trainingKeys.session(uid, sessionId)
    queryClient.setQueryData(sessionKey, before)
    if ((operation === 'finish' || operation === 'discard') && queryClient.getQueryData(activeKey) == null) {
      queryClient.setQueryData(activeKey, before)
    }
    const restore = (key, oldValue, shownValue) => {
      if (shownValue === undefined || queryClient.getQueryData(key) !== shownValue) return
      if (oldValue === undefined) queryClient.removeQueries({ queryKey: key, exact: true })
      else queryClient.setQueryData(key, oldValue)
    }
    restore(trainingKeys.stats(uid), previous?.training, optimistic?.training)
    restore(trainingKeys.reports(uid), previous?.reports, optimistic?.reports)
    for (const [exerciseId, shown] of Object.entries(optimistic?.exercises ?? {})) {
      restore(trainingKeys.exerciseStats(uid, exerciseId), previous?.exercises?.[exerciseId], shown)
    }
    queryClient.invalidateQueries({ queryKey: activeKey })
    queryClient.invalidateQueries({ queryKey: sessionKey })
    queryClient.invalidateQueries({ queryKey: trainingKeys.stats(uid) })
    queryClient.invalidateQueries({ queryKey: trainingKeys.reports(uid) })
    queryClient.invalidateQueries({ queryKey: ['exerciseStats', uid] })
    queryClient.invalidateQueries({ queryKey: trainingKeys.history(uid) })
  }
  queryClient.setQueryData(trainingKeys.writeStatus(uid, sessionId), 'rejected')
  queryClient.setQueryData(trainingKeys.writeIssue(uid), { sessionId, operation, message: errorMessage(error) })
}
