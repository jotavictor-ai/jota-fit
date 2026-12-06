import { useMemo } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { countActiveStudents, listMyCoaches, listOpenInvites, listStudents } from '@/lib/coach'

export const keys = {
  students: (uid) => ['students', uid],
  activeCount: (uid) => ['students', uid, 'activeCount'],
  invites: (uid) => ['invites', uid],
  coaches: (uid) => ['coaches', uid],
}

const retryUnlessOffline = (count, error) => error?.code !== 'unavailable' && count < 3

export function useStudents({ enabled = true } = {}) {
  const { user } = useAuth()
  const uid = user?.uid
  return useQuery({
    queryKey: keys.students(uid),
    queryFn: () => listStudents(uid),
    enabled: Boolean(uid) && enabled,
    retry: retryUnlessOffline,
  })
}

export function useActiveStudentCount() {
  const { user } = useAuth()
  const uid = user?.uid
  return useQuery({
    queryKey: keys.activeCount(uid),
    queryFn: () => countActiveStudents(uid),
    enabled: Boolean(uid),
    retry: retryUnlessOffline,
  })
}

export function usePagedStudents() {
  const { user } = useAuth()
  const uid = user?.uid
  const query = useInfiniteQuery({
    queryKey: [...keys.students(uid), 'pages'],
    queryFn: ({ pageParam }) => listStudents(uid, { cursor: pageParam, size: 20 }),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(uid),
    retry: retryUnlessOffline,
  })
  const links = useMemo(() => query.data?.pages.flatMap((page) => page.links), [query.data])
  return { ...query, data: links }
}

export function useOpenInvites() {
  const { user } = useAuth()
  const uid = user?.uid
  return useQuery({ queryKey: keys.invites(uid), queryFn: () => listOpenInvites(uid), enabled: Boolean(uid), retry: retryUnlessOffline })
}

export function useMyCoaches() {
  const { user } = useAuth()
  const uid = user?.uid
  return useQuery({
    queryKey: keys.coaches(uid), queryFn: () => listMyCoaches(uid), enabled: Boolean(uid),
    retry: retryUnlessOffline,
  })
}
