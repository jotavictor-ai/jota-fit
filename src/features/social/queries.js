import { useQuery, useQueryClient } from '@tanstack/react-query'
import { blockKeys, useMyBlocks } from '@/lib/social/shared'
import {
  getFollowRelation,
  getPublishedWorkoutPost,
  getSocialProfile,
  listAuthorPosts,
  listBlockedUsers,
  listClubPeersWithProfiles,
  listFollowers,
  listFollowing,
  listPendingRequests,
  loadFeedPosts,
  searchOpenProfiles,
} from '@/lib/social/service'

export const socialKeys = {
  all: ['social'],
  myProfile: (uid) => ['social', 'profile', uid],
  summary: (uid) => ['social', 'summary', uid],
  person: (personUid) => ['social', 'profile', personUid],
  follow: (followerUid, targetUid) => ['social', 'follow', followerUid, targetUid],
  following: (uid) => ['social', 'following', uid],
  followers: (uid) => ['social', 'followers', uid],
  pending: (uid) => ['social', 'pending', uid],
  blocked: (uid) => ['social', 'blocked', uid],
  feed: (uid) => ['social', 'feed', uid],
  authorPosts: (authorUid) => ['social', 'posts', authorUid],
  publishedSession: (uid, sessionId) => ['social', 'published', uid, sessionId],
  search: (term) => ['social', 'search', term],
  clubPeers: (uid) => ['social', 'clubPeers', uid],
}

export function useMySocialProfile(uid) {
  return useQuery({
    queryKey: socialKeys.myProfile(uid),
    queryFn: () => getSocialProfile(uid),
    enabled: Boolean(uid),
  })
}

export function useSocialProfile(personUid) {
  return useQuery({
    queryKey: socialKeys.person(personUid),
    queryFn: () => getSocialProfile(personUid),
    enabled: Boolean(personUid),
    retry: (count, error) => error?.code !== 'permission-denied' && count < 1,
  })
}

export function useFollowRelation(followerUid, targetUid) {
  return useQuery({
    queryKey: socialKeys.follow(followerUid, targetUid),
    queryFn: () => getFollowRelation(followerUid, targetUid),
    enabled: Boolean(followerUid && targetUid && followerUid !== targetUid),
  })
}

export function useFollowing(uid, enabled = true) {
  return useQuery({
    queryKey: socialKeys.following(uid),
    queryFn: () => listFollowing(uid),
    enabled: Boolean(uid && enabled),
  })
}

export function usePendingRequests(uid, enabled = true) {
  return useQuery({
    queryKey: socialKeys.pending(uid),
    queryFn: () => listPendingRequests(uid),
    enabled: Boolean(uid && enabled),
  })
}

export function useFollowers(uid, enabled = true) {
  return useQuery({
    queryKey: socialKeys.followers(uid),
    queryFn: () => listFollowers(uid),
    enabled: Boolean(uid && enabled),
  })
}

export function useBlockedUsers(uid, enabled = true) {
  return useQuery({
    queryKey: socialKeys.blocked(uid),
    queryFn: () => listBlockedUsers(uid),
    enabled: Boolean(uid && enabled),
  })
}

export function useFeedPosts(uid, { followingUids = [], page = 1, perAuthorLimit = 10, enabled = true } = {}) {
  const blocks = useMyBlocks(uid)
  const blockedList = blocks.data ? [...blocks.data].sort() : []
  const followedKey = [...followingUids].sort().join(',')

  return useQuery({
    queryKey: [...socialKeys.feed(uid), followedKey, blockedList.join(','), page, perAuthorLimit],
    queryFn: () =>
      loadFeedPosts(uid, {
        followingUids,
        blockedUids: blocks.data ?? new Set(),
        perAuthorLimit,
        page,
      }),
    enabled: Boolean(uid && enabled && !blocks.isPending),
  })
}

export function useAuthorPosts(authorUid, { enabled = true, pageSize = 10 } = {}) {
  return useQuery({
    queryKey: [...socialKeys.authorPosts(authorUid), pageSize],
    queryFn: () => listAuthorPosts(authorUid, { pageSize }),
    enabled: Boolean(authorUid && enabled),
    retry: (count, error) => error?.code !== 'permission-denied' && count < 1,
  })
}

export function usePublishedWorkoutPost(uid, sessionId, enabled = true) {
  return useQuery({
    queryKey: socialKeys.publishedSession(uid, sessionId),
    queryFn: () => getPublishedWorkoutPost(uid, sessionId),
    enabled: Boolean(uid && sessionId && enabled),
  })
}

export function useSearchOpenProfiles(uid, term, { enabled = true } = {}) {
  const blocks = useMyBlocks(uid)
  const blockedList = blocks.data ? [...blocks.data].sort() : []
  return useQuery({
    queryKey: [...socialKeys.search(term), blockedList.join(',')],
    queryFn: () =>
      searchOpenProfiles(term, {
        excludeUid: uid,
        blockedUids: blocks.data ?? new Set(),
        max: 10,
      }),
    enabled: Boolean(uid && enabled && !blocks.isPending),
  })
}

export function useClubPeers(uid, { enabled = true } = {}) {
  const blocks = useMyBlocks(uid)
  const blockedList = blocks.data ? [...blocks.data].sort() : []
  return useQuery({
    queryKey: [...socialKeys.clubPeers(uid), blockedList.join(',')],
    queryFn: () => listClubPeersWithProfiles(uid, { blockedUids: blocks.data ?? new Set() }),
    enabled: Boolean(uid && enabled && !blocks.isPending),
  })
}

export function useInvalidateSocial() {
  const queryClient = useQueryClient()
  return (uid) => {
    queryClient.invalidateQueries({ queryKey: socialKeys.all })
    if (uid) queryClient.invalidateQueries({ queryKey: blockKeys.mine(uid) })
  }
}
