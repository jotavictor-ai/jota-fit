// Operações Firestore da frente TURMA: clubes, convites de 30 dias, membros, presença e desafios de 7 dias.
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { generateToken, toMillis } from '@/lib/invite-model'
import { collectionDocuments, unavailableError } from '@/lib/reads'
import { monthKey, shiftMonth } from '@/lib/training/dates'
import {
  challengeDates,
  cleanLabel,
  clubInviteExpiry,
  fortalezaToday,
  membershipId,
} from './model'

const withId = (snap) => ({ id: snap.id, ...snap.data() })

const clubRef = (clubId) => doc(db, 'clubs', clubId)
const memberRef = (clubId, uid) => doc(db, 'clubs', clubId, 'members', uid)
const membershipRef = (uid, clubId) => doc(db, 'memberships', membershipId(uid, clubId))
const inviteRef = (token) => doc(db, 'clubInvites', token)
const challengeRef = (clubId, challengeId) => doc(db, 'clubs', clubId, 'challenges', challengeId)
const entryRef = (clubId, challengeId, uid) => doc(db, 'clubs', clubId, 'challenges', challengeId, 'entries', uid)

// ---------- minhas turmas ----------

export async function listMyMemberships(uid) {
  const snap = await getDocs(
    query(collection(db, 'memberships'), where('uid', '==', uid), limit(50)),
  )
  const items = collectionDocuments(snap, uid, 'turma-memberships').map(withId)
  return items.sort((a, b) => (toMillis(b.joinedAt) ?? 0) - (toMillis(a.joinedAt) ?? 0))
}

// ---------- clube e membros ----------

export async function getClub(clubId) {
  const snap = await getDoc(clubRef(clubId))
  if (!snap.exists()) {
    if (snap.metadata.fromCache) throw unavailableError()
    return null
  }
  return withId(snap)
}

export async function listClubMembers(clubId) {
  const snap = await getDocs(query(collection(db, 'clubs', clubId, 'members'), limit(100)))
  if (snap.empty && snap.metadata.fromCache) throw unavailableError()
  return snap.docs
    .map(withId)
    .sort((a, b) => {
      if (a.role === 'dono' && b.role !== 'dono') return -1
      if (b.role === 'dono' && a.role !== 'dono') return 1
      return (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR', { sensitivity: 'base' })
    })
}

export async function createClub({ ownerUid, ownerName, ownerPhotoURL = null, name, showInRanking = false }) {
  const cleanName = cleanLabel(name)
  const ref = doc(collection(db, 'clubs'))
  const clubId = ref.id
  const batch = writeBatch(db)
  batch.set(ref, {
    name: cleanName,
    ownerUid,
    ownerName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  batch.set(memberRef(clubId, ownerUid), {
    uid: ownerUid,
    name: ownerName,
    photoURL: ownerPhotoURL ?? null,
    role: 'dono',
    showInRanking: Boolean(showInRanking),
    inviteToken: null,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  batch.set(membershipRef(ownerUid, clubId), {
    uid: ownerUid,
    clubId,
    clubName: cleanName,
    role: 'dono',
    joinedAt: serverTimestamp(),
  })
  await batch.commit()
  return { id: clubId, name: cleanName, ownerUid, ownerName }
}

export async function renameClub({ clubId, ownerUid, name, openInviteTokens = [] }) {
  const cleanName = cleanLabel(name)
  const batch = writeBatch(db)
  batch.update(clubRef(clubId), { name: cleanName, updatedAt: serverTimestamp() })
  batch.update(membershipRef(ownerUid, clubId), { clubName: cleanName })
  for (const token of openInviteTokens) {
    batch.update(inviteRef(token), { clubName: cleanName })
  }
  await batch.commit()
  return cleanName
}

export async function syncMembershipClubName({ uid, clubId, clubName }) {
  try {
    await updateDoc(membershipRef(uid, clubId), { clubName })
  } catch {
    // Melhor esforço: não bloqueia a tela se estiver offline.
  }
}

export async function leaveClub({ clubId, uid }) {
  const batch = writeBatch(db)
  batch.delete(memberRef(clubId, uid))
  batch.delete(membershipRef(uid, clubId))
  await batch.commit()
}

export async function removeClubMember({ clubId, memberUid }) {
  const batch = writeBatch(db)
  batch.delete(memberRef(clubId, memberUid))
  batch.delete(membershipRef(memberUid, clubId))
  await batch.commit()
}

// ---------- convites da turma (30 dias, multiuso) ----------

export async function listOpenClubInvites(ownerUid, clubId) {
  const snap = await getDocs(
    query(
      collection(db, 'clubInvites'),
      where('ownerUid', '==', ownerUid),
      where('clubId', '==', clubId),
      where('status', '==', 'open'),
      limit(10),
    ),
  )
  return snap.docs
    .map(withId)
    .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0))
}

export async function createClubInvite({ clubId, clubName, ownerUid, ownerName }) {
  const token = generateToken()
  const now = Date.now()
  const expiresAt = Timestamp.fromMillis(clubInviteExpiry(now))
  const data = {
    clubId,
    clubName,
    ownerUid,
    ownerName,
    status: 'open',
    createdAt: serverTimestamp(),
    expiresAt,
  }
  await setDoc(inviteRef(token), data)
  return { ...data, id: token, createdAt: Timestamp.fromMillis(now) }
}

export async function revokeClubInvite(token) {
  return updateDoc(inviteRef(token), { status: 'revoked' })
}

export async function renewClubInvite({ clubId, clubName, ownerUid, ownerName, previousTokens = [] }) {
  const token = generateToken()
  const now = Date.now()
  const expiresAt = Timestamp.fromMillis(clubInviteExpiry(now))
  const data = {
    clubId,
    clubName,
    ownerUid,
    ownerName,
    status: 'open',
    createdAt: serverTimestamp(),
    expiresAt,
  }
  const batch = writeBatch(db)
  for (const oldToken of previousTokens) {
    batch.update(inviteRef(oldToken), { status: 'revoked' })
  }
  batch.set(inviteRef(token), data)
  await batch.commit()
  return { ...data, id: token, createdAt: Timestamp.fromMillis(now) }
}

export async function loadClubInvite(token, uid) {
  const [inviteSnap, memberships] = await Promise.all([
    getDoc(inviteRef(token)),
    listMyMemberships(uid).catch(() => []),
  ])
  if (!inviteSnap.exists()) {
    if (inviteSnap.metadata.fromCache) throw unavailableError()
    return { invite: null, isMember: false }
  }
  const invite = withId(inviteSnap)
  const isMember = memberships.some((item) => item.clubId === invite.clubId)
  return { invite, isMember }
}

export async function joinClubByInvite({ invite, uid, profile, showInRanking = false }) {
  const batch = writeBatch(db)
  batch.set(memberRef(invite.clubId, uid), {
    uid,
    name: profile.name,
    photoURL: profile.photoURL ?? null,
    role: 'membro',
    showInRanking: Boolean(showInRanking),
    inviteToken: invite.id,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  batch.set(membershipRef(uid, invite.clubId), {
    uid,
    clubId: invite.clubId,
    clubName: invite.clubName,
    role: 'membro',
    joinedAt: serverTimestamp(),
  })
  await batch.commit()
}

// ---------- presença e visibilidade ----------

export async function listVisiblePresence(clubId, startDate, endDate) {
  const snap = await getDocs(
    query(
      collection(db, 'clubs', clubId, 'presence'),
      where('visible', '==', true),
      where('date', '>=', startDate),
      where('date', '<=', endDate),
      limit(500),
    ),
  )
  return snap.docs.map(withId)
}

export async function listOwnPresence(clubId, uid, startDate, endDate) {
  const snap = await getDocs(
    query(
      collection(db, 'clubs', clubId, 'presence'),
      where('uid', '==', uid),
      where('date', '>=', startDate),
      where('date', '<=', endDate),
      limit(65),
    ),
  )
  return snap.docs.map(withId)
}

// Liga ou desliga "Aparecer no ranking" e atualiza a visibilidade da própria presença no mesmo batch.
// Se desligar, preserva visible: true apenas nas datas cobertas por desafios em que a pessoa entrou.
export async function setShowInRanking({ clubId, uid, showInRanking, challenges = [], todayKey = fortalezaToday() }) {
  const since = `${shiftMonth(monthKey(todayKey), -1)}-01`
  const [ownPresence, joinedChallenges] = await Promise.all([
    listOwnPresence(clubId, uid, since, todayKey).catch(() => []),
    showInRanking
      ? Promise.resolve([])
      : Promise.all(
          challenges.slice(0, 10).map(async (challenge) => {
            const snap = await getDoc(entryRef(clubId, challenge.id, uid)).catch(() => null)
            return snap?.exists() ? challenge : null
          }),
        ).then((list) => list.filter(Boolean)),
  ])

  const batch = writeBatch(db)
  batch.update(memberRef(clubId, uid), {
    showInRanking: Boolean(showInRanking),
    updatedAt: serverTimestamp(),
  })

  for (const item of ownPresence) {
    if (showInRanking) {
      if (!item.visible || item.visibleChallengeId !== null) {
        batch.update(doc(db, 'clubs', clubId, 'presence', item.id), {
          visible: true,
          visibleChallengeId: null,
          updatedAt: serverTimestamp(),
        })
      }
    } else {
      const covering = joinedChallenges.find((ch) => item.date >= ch.startDate && item.date <= ch.endDate)
      const nextVisible = Boolean(covering)
      const nextCid = covering ? covering.id : null
      if (item.visible !== nextVisible || (item.visibleChallengeId ?? null) !== nextCid) {
        batch.update(doc(db, 'clubs', clubId, 'presence', item.id), {
          visible: nextVisible,
          visibleChallengeId: nextCid,
          updatedAt: serverTimestamp(),
        })
      }
    }
  }

  await batch.commit()
}

// ---------- desafios de 7 dias ----------

export async function listClubChallenges(clubId) {
  const snap = await getDocs(
    query(collection(db, 'clubs', clubId, 'challenges'), orderBy('startDate', 'desc'), limit(20)),
  )
  return snap.docs.map(withId)
}

export async function getChallenge(clubId, challengeId) {
  const snap = await getDoc(challengeRef(clubId, challengeId))
  if (!snap.exists()) {
    if (snap.metadata.fromCache) throw unavailableError()
    return null
  }
  return withId(snap)
}

export async function listChallengeEntries(clubId, challengeId) {
  const snap = await getDocs(
    query(collection(db, 'clubs', clubId, 'challenges', challengeId, 'entries'), limit(100)),
  )
  return snap.docs.map(withId)
}

export async function createChallenge({ clubId, title, startDate, ownerUid, ownerName }) {
  const cleanTitle = cleanLabel(title)
  const { endDate, joinDeadlineDate } = challengeDates(startDate)
  const ref = doc(collection(db, 'clubs', clubId, 'challenges'))
  const data = {
    title: cleanTitle,
    startDate,
    endDate,
    joinDeadlineDate,
    status: 'ativo',
    createdBy: ownerUid,
    createdByName: ownerName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    closedAt: null,
  }
  await setDoc(ref, data)
  return { ...data, id: ref.id }
}

export async function closeChallenge({ clubId, challengeId }) {
  return updateDoc(challengeRef(clubId, challengeId), {
    status: 'encerrado',
    closedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export async function joinChallenge({ clubId, challenge, uid, member }) {
  const ownPresence = await listOwnPresence(clubId, uid, challenge.startDate, challenge.endDate).catch(() => [])
  const batch = writeBatch(db)
  batch.set(entryRef(clubId, challenge.id, uid), {
    uid,
    name: member.name,
    photoURL: member.photoURL ?? null,
    joinedAt: serverTimestamp(),
  })
  for (const item of ownPresence) {
    if (!item.visible) {
      batch.update(doc(db, 'clubs', clubId, 'presence', item.id), {
        visible: true,
        visibleChallengeId: challenge.id,
        updatedAt: serverTimestamp(),
      })
    }
  }
  await batch.commit()
}
