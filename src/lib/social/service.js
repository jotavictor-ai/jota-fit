// Camada Firestore da frente SOCIAL: perfis, seguir, feed, publicação, bloqueio, colegas de turma e sair do feed.
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { serverOrCache } from '@/lib/reads'
import { blockId } from '@/lib/social/shared'
import {
  FEED_PAGE_SIZE,
  MAX_FOLLOWED_QUERY,
  buildSocialProfileData,
  buildWorkoutCard,
  followId,
  mergeAndSortFeed,
  normalizeName,
  workoutPostId,
} from './model'

function profileRef(uid) {
  return doc(db, 'profiles', uid)
}

function followRef(followerUid, targetUid) {
  return doc(db, 'follows', followId(followerUid, targetUid))
}

function postRef(authorUid, postId) {
  return doc(db, 'social', authorUid, 'posts', postId)
}

function readDoc(ref) {
  return serverOrCache(
    () => getDoc(ref),
    () => getDocFromCache(ref),
  )
}

function readQuery(q) {
  return serverOrCache(
    () => getDocs(q),
    () => getDocsFromCache(q),
  )
}

// ---------- Perfil social ----------

export async function getSocialProfile(uid) {
  const snap = await readDoc(profileRef(uid))
  return snap.exists() ? { uid: snap.id, ...snap.data() } : null
}

export async function joinSocialFeed(uid, { name, photoURL = null, isPrivate = true }) {
  const base = buildSocialProfileData({ name, photoURL, isPrivate })
  await setDoc(profileRef(uid), {
    ...base,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return { uid, ...base }
}

export async function updateSocialProfile(uid, { name, photoURL = null, isPrivate }) {
  const base = buildSocialProfileData({ name, photoURL, isPrivate })
  await updateDoc(profileRef(uid), {
    ...base,
    updatedAt: serverTimestamp(),
  })
  return { uid, ...base }
}

// Busca perfis abertos por prefixo de nome (até 10 resultados).
export async function searchOpenProfiles(rawText, { excludeUid, blockedUids = new Set(), max = 10 } = {}) {
  const term = normalizeName(rawText)
  const base = collection(db, 'profiles')
  const q = term
    ? query(
        base,
        where('private', '==', false),
        where('nameLower', '>=', term),
        where('nameLower', '<=', `${term}\uf8ff`),
        orderBy('nameLower', 'asc'),
        limit(max),
      )
    : query(base, where('private', '==', false), orderBy('nameLower', 'asc'), limit(max))

  const snap = await readQuery(q)
  const blocked = blockedUids instanceof Set ? blockedUids : new Set(blockedUids)
  return snap.docs
    .map((d) => ({ uid: d.id, ...d.data() }))
    .filter((item) => item.uid !== excludeUid && !blocked.has(item.uid))
}

// Colegas das minhas turmas que já entraram no feed (mesmo se o perfil for fechado).
export async function listClubPeersWithProfiles(uid, { blockedUids = new Set() } = {}) {
  const blocked = blockedUids instanceof Set ? blockedUids : new Set(blockedUids)
  const membershipsSnap = await readQuery(
    query(collection(db, 'memberships'), where('uid', '==', uid), limit(10)),
  )
  if (membershipsSnap.empty) return []

  const peerClubs = new Map()
  const memberReads = await Promise.allSettled(
    membershipsSnap.docs.map(async (mDoc) => {
      const { clubId, clubName } = mDoc.data()
      if (!clubId) return
      const snap = await readQuery(query(collection(db, 'clubs', clubId, 'members'), limit(30)))
      for (const memberDoc of snap.docs) {
        const memberUid = memberDoc.id
        if (memberUid === uid || blocked.has(memberUid)) continue
        if (!peerClubs.has(memberUid)) {
          peerClubs.set(memberUid, clubName || 'Sua turma')
        }
      }
    }),
  )
  void memberReads

  const candidateUids = [...peerClubs.keys()].slice(0, 25)
  if (!candidateUids.length) return []

  const profileReads = await Promise.allSettled(
    candidateUids.map(async (peerUid) => {
      const snap = await readDoc(profileRef(peerUid))
      if (!snap.exists()) return null
      return {
        uid: peerUid,
        ...snap.data(),
        clubName: peerClubs.get(peerUid),
      }
    }),
  )

  return profileReads
    .filter((res) => res.status === 'fulfilled' && res.value)
    .map((res) => res.value)
    .sort((a, b) => (a.nameLower ?? '').localeCompare(b.nameLower ?? ''))
}

// ---------- Seguir ----------

export async function getFollowRelation(followerUid, targetUid) {
  if (!followerUid || !targetUid || followerUid === targetUid) return null
  const snap = await readDoc(followRef(followerUid, targetUid))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

export async function followPerson({ followerUid, followerProfile, targetUid, targetProfile }) {
  const status = targetProfile.private ? 'pending' : 'accepted'
  const payload = {
    follower: followerUid,
    target: targetUid,
    status,
    followerName: followerProfile.name,
    followerPhotoURL: followerProfile.photoURL ?? null,
    targetName: targetProfile.name,
    targetPhotoURL: targetProfile.photoURL ?? null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
  await setDoc(followRef(followerUid, targetUid), payload)
  return { id: followId(followerUid, targetUid), ...payload }
}

export async function deleteFollow(followerUid, targetUid) {
  await deleteDoc(followRef(followerUid, targetUid))
}

export async function acceptFollowRequest(targetUid, followerUid) {
  await updateDoc(followRef(followerUid, targetUid), {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  })
}

export async function listFollowing(uid) {
  const snap = await readQuery(
    query(collection(db, 'follows'), where('follower', '==', uid), where('status', '==', 'accepted'), limit(50)),
  )
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export async function listPendingRequests(uid) {
  const snap = await readQuery(
    query(
      collection(db, 'follows'),
      where('target', '==', uid),
      where('status', '==', 'pending'),
      orderBy('createdAt', 'desc'),
      limit(50),
    ),
  )
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export async function listFollowers(uid) {
  const snap = await readQuery(
    query(
      collection(db, 'follows'),
      where('target', '==', uid),
      where('status', '==', 'accepted'),
      orderBy('createdAt', 'desc'),
      limit(50),
    ),
  )
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

// ---------- Posts e Feed ----------

export async function listAuthorPosts(authorUid, { pageSize = FEED_PAGE_SIZE, afterDoc = null } = {}) {
  const constraints = [
    where('hidden', '==', false),
    orderBy('createdAt', 'desc'),
    limit(pageSize + 1),
  ]
  if (afterDoc) constraints.splice(2, 0, startAfter(afterDoc))
  const snap = await readQuery(query(collection(db, 'social', authorUid, 'posts'), ...constraints))
  const hasMore = snap.docs.length > pageSize
  const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs
  return {
    items: docs.map((d) => ({ id: d.id, ...d.data() })),
    hasMore,
    lastDoc: docs.at(-1) ?? null,
  }
}

export async function loadFeedPosts(
  uid,
  { followingUids = [], blockedUids = new Set(), perAuthorLimit = 10, page = 1, pageSize = FEED_PAGE_SIZE } = {},
) {
  const blocked = blockedUids instanceof Set ? blockedUids : new Set(blockedUids)
  const authors = [
    uid,
    ...followingUids.filter((id) => id && id !== uid && !blocked.has(id)).slice(0, MAX_FOLLOWED_QUERY),
  ]

  const results = await Promise.allSettled(
    authors.map(async (authorUid) => {
      const snap = await readQuery(
        query(
          collection(db, 'social', authorUid, 'posts'),
          where('hidden', '==', false),
          orderBy('createdAt', 'desc'),
          limit(perAuthorLimit),
        ),
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    }),
  )

  const buckets = []
  let firstError = null
  let hitAuthorCap = false
  let succeededCount = 0

  for (const res of results) {
    if (res.status === 'fulfilled') {
      succeededCount += 1
      buckets.push(res.value)
      if (res.value.length >= perAuthorLimit) hitAuthorCap = true
    } else if (res.reason?.code !== 'permission-denied' && !firstError) {
      firstError = res.reason
    }
  }

  if (succeededCount === 0 && firstError) throw firstError

  const merged = mergeAndSortFeed(buckets, { blockedUids: blocked, pageSize, page })
  return {
    ...merged,
    hasMore: merged.hasMore || hitAuthorCap,
    hitAuthorCap,
  }
}

export async function getPublishedWorkoutPost(uid, sessionId) {
  const id = workoutPostId(sessionId)
  try {
    const snap = await readDoc(postRef(uid, id))
    return snap.exists() ? { id: snap.id, ...snap.data() } : null
  } catch (error) {
    if (error?.code === 'permission-denied') {
      return { id, hiddenByModeration: true }
    }
    throw error
  }
}

export async function publishWorkoutPost({ uid, socialProfile, session, caption = '' }) {
  const card = buildWorkoutCard(
    session,
    { uid, name: socialProfile.name, photoURL: socialProfile.photoURL ?? null },
    caption,
  )
  const id = workoutPostId(session.id)
  await setDoc(postRef(uid, id), {
    ...card,
    createdAt: serverTimestamp(),
  })
  return { id, ...card }
}

export async function deleteWorkoutPost(uid, postId) {
  await deleteDoc(postRef(uid, postId))
}

// ---------- Bloqueio ----------

// Cria bloqueio e desfaz seguir nos dois sentidos no mesmo batch (sem falhar se algum follow não existir).
export async function blockUser(myUid, targetUid) {
  const outRef = followRef(myUid, targetUid)
  const inRef = followRef(targetUid, myUid)
  const [outSnap, inSnap] = await Promise.all([
    getDoc(outRef).catch(() => null),
    getDoc(inRef).catch(() => null),
  ])

  const batch = writeBatch(db)
  batch.set(doc(db, 'blocks', blockId(myUid, targetUid)), {
    blocker: myUid,
    blocked: targetUid,
    at: serverTimestamp(),
  })
  if (outSnap?.exists()) batch.delete(outRef)
  if (inSnap?.exists()) batch.delete(inRef)
  await batch.commit()
}

export async function unblockUser(myUid, targetUid) {
  await deleteDoc(doc(db, 'blocks', blockId(myUid, targetUid)))
}

export async function listBlockedUsers(myUid) {
  const snap = await readQuery(query(collection(db, 'blocks'), where('blocker', '==', myUid), limit(100)))
  const entries = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  if (!entries.length) return []

  const enriched = await Promise.all(
    entries.map(async (entry) => {
      try {
        const pSnap = await readDoc(profileRef(entry.blocked))
        if (pSnap.exists()) {
          const data = pSnap.data()
          return { uid: entry.blocked, name: data.name, photoURL: data.photoURL ?? null, at: entry.at }
        }
      } catch {
        // Bloqueio mútuo ou perfil apagado: mostra rótulo neutro com opção de desbloquear.
      }
      return { uid: entry.blocked, name: 'Conta bloqueada', photoURL: null, at: entry.at }
    }),
  )
  return enriched
}

// ---------- Sair do feed ----------

async function commitDeleteRefs(refs) {
  const CHUNK = 400
  for (let i = 0; i < refs.length; i += CHUNK) {
    const batch = writeBatch(db)
    for (const ref of refs.slice(i, i + CHUNK)) batch.delete(ref)
    await batch.commit()
  }
}

export async function leaveSocialFeed(myUid) {
  const [postsSnap, outFollowsSnap, inFollowsSnap] = await Promise.all([
    getDocs(query(collection(db, 'social', myUid, 'posts'), where('hidden', '==', false), limit(200))),
    getDocs(query(collection(db, 'follows'), where('follower', '==', myUid), limit(200))),
    getDocs(query(collection(db, 'follows'), where('target', '==', myUid), limit(200))),
  ])

  const refs = [
    ...postsSnap.docs.map((d) => d.ref),
    ...outFollowsSnap.docs.map((d) => d.ref),
    ...inFollowsSnap.docs.map((d) => d.ref),
    profileRef(myUid),
  ]
  await commitDeleteRefs(refs)
}
