import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { listMyCoaches, listOpenInvites, listStudents } from '@/lib/coach'

export const keys = {
  students: (uid) => ['students', uid],
  invites: (uid) => ['invites', uid],
  coaches: (uid) => ['coaches', uid],
}

export function useStudents({ enabled = true } = {}) {
  const { user } = useAuth()
  const uid = user?.uid
  return useQuery({
    queryKey: keys.students(uid),
    queryFn: () => listStudents(uid),
    enabled: Boolean(uid) && enabled,
  })
}

export function useOpenInvites() {
  const { user } = useAuth()
  const uid = user?.uid
  return useQuery({ queryKey: keys.invites(uid), queryFn: () => listOpenInvites(uid), enabled: Boolean(uid) })
}

export function useMyCoaches() {
  const { user } = useAuth()
  const uid = user?.uid
  return useQuery({ queryKey: keys.coaches(uid), queryFn: () => listMyCoaches(uid), enabled: Boolean(uid) })
}
