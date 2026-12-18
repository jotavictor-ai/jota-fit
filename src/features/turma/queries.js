import { useQuery } from '@tanstack/react-query'
import {
  getChallenge,
  getClub,
  listChallengeEntries,
  listClubChallenges,
  listClubMembers,
  listMyMemberships,
  listOpenClubInvites,
  listOwnPresence,
  listVisiblePresence,
  loadClubInvite,
} from '@/lib/turma/service'

export const turmaKeys = {
  all: ['turma'],
  memberships: (uid) => ['turma', 'memberships', uid],
  club: (clubId) => ['turma', 'club', clubId],
  members: (clubId) => ['turma', 'members', clubId],
  invites: (ownerUid, clubId) => ['turma', 'invites', ownerUid, clubId],
  invite: (token, uid) => ['turma', 'invite', token, uid],
  presence: (clubId, start, end) => ['turma', 'presence', clubId, start, end],
  ownPresence: (clubId, uid, start, end) => ['turma', 'own-presence', clubId, uid, start, end],
  challenges: (clubId) => ['turma', 'challenges', clubId],
  challenge: (clubId, challengeId) => ['turma', 'challenge', clubId, challengeId],
  entries: (clubId, challengeId) => ['turma', 'entries', clubId, challengeId],
}

export function useMyMemberships(uid, options = {}) {
  return useQuery({
    queryKey: turmaKeys.memberships(uid),
    queryFn: () => listMyMemberships(uid),
    enabled: Boolean(uid) && (options.enabled ?? true),
    staleTime: 60_000,
  })
}

export function useClub(clubId) {
  return useQuery({
    queryKey: turmaKeys.club(clubId),
    queryFn: () => getClub(clubId),
    enabled: Boolean(clubId),
    staleTime: 60_000,
  })
}

export function useClubMembers(clubId, enabled = true) {
  return useQuery({
    queryKey: turmaKeys.members(clubId),
    queryFn: () => listClubMembers(clubId),
    enabled: Boolean(clubId) && enabled,
    staleTime: 60_000,
  })
}

export function useOpenClubInvites(ownerUid, clubId, enabled = true) {
  return useQuery({
    queryKey: turmaKeys.invites(ownerUid, clubId),
    queryFn: () => listOpenClubInvites(ownerUid, clubId),
    enabled: Boolean(ownerUid && clubId) && enabled,
    staleTime: 60_000,
  })
}

export function useClubInvite(token, uid, enabled = true) {
  return useQuery({
    queryKey: turmaKeys.invite(token, uid),
    queryFn: () => loadClubInvite(token, uid),
    enabled: Boolean(token && uid) && enabled,
    staleTime: 0,
  })
}

export function useVisiblePresence(clubId, startDate, endDate, enabled = true) {
  return useQuery({
    queryKey: turmaKeys.presence(clubId, startDate, endDate),
    queryFn: () => listVisiblePresence(clubId, startDate, endDate),
    enabled: Boolean(clubId && startDate && endDate) && enabled,
    staleTime: 30_000,
  })
}

export function useOwnPresence(clubId, uid, startDate, endDate, enabled = true) {
  return useQuery({
    queryKey: turmaKeys.ownPresence(clubId, uid, startDate, endDate),
    queryFn: () => listOwnPresence(clubId, uid, startDate, endDate),
    enabled: Boolean(clubId && uid && startDate && endDate) && enabled,
    staleTime: 30_000,
  })
}

export function useClubChallenges(clubId, enabled = true) {
  return useQuery({
    queryKey: turmaKeys.challenges(clubId),
    queryFn: () => listClubChallenges(clubId),
    enabled: Boolean(clubId) && enabled,
    staleTime: 60_000,
  })
}

export function useChallenge(clubId, challengeId) {
  return useQuery({
    queryKey: turmaKeys.challenge(clubId, challengeId),
    queryFn: () => getChallenge(clubId, challengeId),
    enabled: Boolean(clubId && challengeId),
    staleTime: 60_000,
  })
}

export function useChallengeEntries(clubId, challengeId, enabled = true) {
  return useQuery({
    queryKey: turmaKeys.entries(clubId, challengeId),
    queryFn: () => listChallengeEntries(clubId, challengeId),
    enabled: Boolean(clubId && challengeId) && enabled,
    staleTime: 30_000,
  })
}
