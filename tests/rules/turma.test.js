// Regras da frente TURMA: clubes, membros, convites de 30 dias, presença validada por sessão, desafios de 7 dias.
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { addDays, localDateKey } from '../../src/lib/training/dates.js'
import { ANA, BETO, JOAO, PAULA, aluno, createEnv, personal, seed, sessionData, token } from './setup.js'

const DAY = 24 * 60 * 60 * 1000
const FORTALEZA = 'America/Fortaleza'
const CLUB = 'turma-manha'
const CLUB_2 = 'turma-noite'
const INV_OPEN = token('turmaOpen')
const INV_EXPIRED = token('turmaExpired')
const INV_REVOKED = token('turmaRevoked')

const todayKey = () => localDateKey(Date.now(), FORTALEZA)
const past = Timestamp.fromDate(new Date('2026-10-01T10:00:00Z'))

function createClubBatch(db, {
  clubId = CLUB_2,
  ownerUid = JOAO,
  ownerName = JOAO,
  name = 'Calistenia 19h',
  showInRanking = false,
  withMember = true,
  withMembership = true,
  clubOverrides = {},
  memberOverrides = {},
  membershipOverrides = {},
}) {
  const batch = writeBatch(db)
  batch.set(doc(db, 'clubs', clubId), {
    name,
    ownerUid,
    ownerName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...clubOverrides,
  })
  if (withMember) {
    batch.set(doc(db, 'clubs', clubId, 'members', ownerUid), {
      uid: ownerUid,
      name: ownerName,
      photoURL: null,
      role: 'dono',
      showInRanking,
      inviteToken: null,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...memberOverrides,
    })
  }
  if (withMembership) {
    batch.set(doc(db, 'memberships', `${ownerUid}_${clubId}`), {
      uid: ownerUid,
      clubId,
      clubName: name,
      role: 'dono',
      joinedAt: serverTimestamp(),
      ...membershipOverrides,
    })
  }
  return batch.commit()
}

function joinClubBatch(db, {
  clubId = CLUB,
  clubName = 'Turma das 7h',
  uid = BETO,
  name = BETO,
  inviteToken = INV_OPEN,
  showInRanking = false,
  withMember = true,
  withMembership = true,
  memberOverrides = {},
  membershipOverrides = {},
}) {
  const batch = writeBatch(db)
  if (withMember) {
    batch.set(doc(db, 'clubs', clubId, 'members', uid), {
      uid,
      name,
      photoURL: null,
      role: 'membro',
      showInRanking,
      inviteToken,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...memberOverrides,
    })
  }
  if (withMembership) {
    batch.set(doc(db, 'memberships', `${uid}_${clubId}`), {
      uid,
      clubId,
      clubName,
      role: 'membro',
      joinedAt: serverTimestamp(),
      ...membershipOverrides,
    })
  }
  return batch.commit()
}

function newClubInvite(overrides = {}) {
  return {
    clubId: CLUB,
    clubName: 'Turma das 7h',
    ownerUid: JOAO,
    ownerName: JOAO,
    status: 'open',
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 30 * DAY - 60 * 60 * 1000),
    ...overrides,
  }
}

function newChallenge(startDate, overrides = {}) {
  return {
    title: 'Semana sem falhar',
    startDate,
    endDate: addDays(startDate, 6),
    joinDeadlineDate: addDays(startDate, 1),
    status: 'ativo',
    createdBy: JOAO,
    createdByName: JOAO,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    closedAt: null,
    ...overrides,
  }
}

function newPresence(uid, date, sessionId, overrides = {}) {
  return {
    uid,
    date,
    sessionId,
    visible: true,
    visibleChallengeId: null,
    recordedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

let env

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  const today = todayKey()
  const yesterday = addDays(today, -1)
  const threeDaysAgo = addDays(today, -3)
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'clubs', CLUB), {
      name: 'Turma das 7h',
      ownerUid: JOAO,
      ownerName: JOAO,
      createdAt: past,
      updatedAt: past,
    })
    await setDoc(doc(db, 'clubs', CLUB, 'members', JOAO), {
      uid: JOAO,
      name: JOAO,
      photoURL: null,
      role: 'dono',
      showInRanking: true,
      inviteToken: null,
      joinedAt: past,
      updatedAt: past,
    })
    await setDoc(doc(db, 'memberships', `${JOAO}_${CLUB}`), {
      uid: JOAO,
      clubId: CLUB,
      clubName: 'Turma das 7h',
      role: 'dono',
      joinedAt: past,
    })
    // Ana já é membro e aparece no ranking.
    await setDoc(doc(db, 'clubs', CLUB, 'members', ANA), {
      uid: ANA,
      name: ANA,
      photoURL: null,
      role: 'membro',
      showInRanking: true,
      inviteToken: INV_OPEN,
      joinedAt: past,
      updatedAt: past,
    })
    await setDoc(doc(db, 'memberships', `${ANA}_${CLUB}`), {
      uid: ANA,
      clubId: CLUB,
      clubName: 'Turma das 7h',
      role: 'membro',
      joinedAt: past,
    })
    // Convites da turma
    await setDoc(doc(db, 'clubInvites', INV_OPEN), {
      clubId: CLUB,
      clubName: 'Turma das 7h',
      ownerUid: JOAO,
      ownerName: JOAO,
      status: 'open',
      createdAt: past,
      expiresAt: Timestamp.fromMillis(Date.now() + 20 * DAY),
    })
    await setDoc(doc(db, 'clubInvites', INV_EXPIRED), {
      clubId: CLUB,
      clubName: 'Turma das 7h',
      ownerUid: JOAO,
      ownerName: JOAO,
      status: 'open',
      createdAt: past,
      expiresAt: Timestamp.fromMillis(Date.now() - DAY),
    })
    await setDoc(doc(db, 'clubInvites', INV_REVOKED), {
      clubId: CLUB,
      clubName: 'Turma das 7h',
      ownerUid: JOAO,
      ownerName: JOAO,
      status: 'revoked',
      createdAt: past,
      expiresAt: Timestamp.fromMillis(Date.now() + 20 * DAY),
    })
    // Sessões reais para testes de presença
    await setDoc(doc(db, 'users', ANA, 'sessions', 'sDoneToday'), sessionData({
      status: 'done',
      date: today,
      finishedAt: Timestamp.now(),
    }))
    await setDoc(doc(db, 'users', ANA, 'sessions', 'sDoneYesterday'), sessionData({
      status: 'done',
      date: yesterday,
      finishedAt: Timestamp.now(),
    }))
    await setDoc(doc(db, 'users', ANA, 'sessions', 'sDoneOld'), sessionData({
      status: 'done',
      date: threeDaysAgo,
      finishedAt: Timestamp.now(),
    }))
    await setDoc(doc(db, 'users', ANA, 'sessions', 'sActiveToday'), sessionData({
      status: 'active',
      date: today,
    }))
    await setDoc(doc(db, 'users', BETO, 'sessions', 'sBetoToday'), sessionData({
      status: 'done',
      date: today,
      finishedAt: Timestamp.now(),
    }))
  })
})

afterAll(async () => {
  await env?.cleanup()
})

describe('turma: criar e renomear clube', () => {
  test('personal cria turma em batch com membro dono e membership', async () => {
    await assertSucceeds(createClubBatch(personal(env, JOAO), {}))
    const snap = await assertSucceeds(getDoc(doc(personal(env, JOAO), 'clubs', CLUB_2)))
    expect(snap.data().name).toBe('Calistenia 19h')
  })

  test('aluno não cria turma, nem personal sem batch completo ou nome inválido', async () => {
    await assertFails(createClubBatch(aluno(env, ANA), { ownerUid: ANA, ownerName: ANA }))
    await assertFails(createClubBatch(personal(env, JOAO), { withMember: false }))
    await assertFails(createClubBatch(personal(env, JOAO), { withMembership: false }))
    await assertFails(createClubBatch(personal(env, JOAO), { name: 'A' }))
    await assertFails(createClubBatch(personal(env, JOAO), { name: 'x'.repeat(41) }))
    await assertFails(createClubBatch(personal(env, JOAO), { clubId: 'praxis_turma' }))
    await assertFails(createClubBatch(personal(env, JOAO), { clubOverrides: { ownerUid: PAULA } }))
  })

  test('só o dono renomeia a turma; membro e outro personal não renomeiam; ninguém apaga', async () => {
    await assertSucceeds(updateDoc(doc(personal(env, JOAO), 'clubs', CLUB), { name: 'Turma 7h30', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(aluno(env, ANA), 'clubs', CLUB), { name: 'Hack', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(personal(env, PAULA), 'clubs', CLUB), { name: 'Hack', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(personal(env, JOAO), 'clubs', CLUB), { name: 'X', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(personal(env, JOAO), 'clubs', CLUB), { ownerUid: PAULA, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(personal(env, JOAO), 'clubs', CLUB)))
  })
})

describe('turma: convites (30 dias), entrar, sair e remover', () => {
  test('dono cria, lista e revoga convite de até 30 dias; aluno e outro personal não', async () => {
    const newTok = token('novoLink30d')
    await assertSucceeds(setDoc(doc(personal(env, JOAO), 'clubInvites', newTok), newClubInvite()))
    await assertSucceeds(getDocs(query(collection(personal(env, JOAO), 'clubInvites'), where('ownerUid', '==', JOAO))))
    await assertSucceeds(updateDoc(doc(personal(env, JOAO), 'clubInvites', newTok), { status: 'revoked' }))

    // Validade acima de 30 dias falha
    await assertFails(setDoc(doc(personal(env, JOAO), 'clubInvites', token('muitoLongo')), newClubInvite({
      expiresAt: Timestamp.fromMillis(Date.now() + 31 * DAY),
    })))
    // Aluno e outro personal não criam nem revogam
    await assertFails(setDoc(doc(aluno(env, ANA), 'clubInvites', token('anaInv')), newClubInvite({ ownerUid: ANA, ownerName: ANA })))
    await assertFails(setDoc(doc(personal(env, PAULA), 'clubInvites', token('paulaInv')), newClubInvite({ ownerUid: PAULA, ownerName: PAULA })))
    await assertFails(updateDoc(doc(aluno(env, ANA), 'clubInvites', INV_OPEN), { status: 'revoked' }))
    await assertFails(getDocs(query(collection(aluno(env, BETO), 'clubInvites'), where('ownerUid', '==', JOAO))))
  })

  test('não-membro não lê turma, membros, presença nem desafios', async () => {
    const db = aluno(env, BETO)
    await assertFails(getDoc(doc(db, 'clubs', CLUB)))
    await assertFails(getDocs(collection(db, 'clubs', CLUB, 'members')))
    await assertFails(getDocs(query(collection(db, 'clubs', CLUB, 'presence'), where('visible', '==', true))))
    await assertFails(getDocs(collection(db, 'clubs', CLUB, 'challenges')))
    // Mas quem tem o token lê o convite pelo id
    await assertSucceeds(getDoc(doc(db, 'clubInvites', INV_OPEN)))
  })

  test('aluno entra por convite aberto em batch com memberships; convite vencido ou revogado falha', async () => {
    await assertFails(joinClubBatch(aluno(env, BETO), { inviteToken: INV_EXPIRED }))
    await assertFails(joinClubBatch(aluno(env, BETO), { inviteToken: INV_REVOKED }))
    await assertFails(joinClubBatch(aluno(env, BETO), { inviteToken: token('naoExiste') }))
    await assertFails(joinClubBatch(aluno(env, BETO), { withMembership: false }))
    await assertFails(joinClubBatch(aluno(env, BETO), { withMember: false }))
    // Personal não coloca aluno sem consentimento
    await assertFails(joinClubBatch(personal(env, JOAO), { uid: BETO, name: BETO }))

    // Entrada válida (padrão showInRanking: false)
    await assertSucceeds(joinClubBatch(aluno(env, BETO), { showInRanking: false }))
    await assertSucceeds(getDoc(doc(aluno(env, BETO), 'clubs', CLUB)))
  })

  test('membro altera próprio showInRanking, sai da turma e dono remove membro', async () => {
    await assertSucceeds(joinClubBatch(aluno(env, BETO), { showInRanking: false }))
    await assertSucceeds(updateDoc(doc(aluno(env, BETO), 'clubs', CLUB, 'members', BETO), {
      showInRanking: true,
      updatedAt: serverTimestamp(),
    }))
    // Não muda o de outra pessoa nem promove a dono
    await assertFails(updateDoc(doc(aluno(env, BETO), 'clubs', CLUB, 'members', ANA), {
      showInRanking: false,
      updatedAt: serverTimestamp(),
    }))
    await assertFails(updateDoc(doc(aluno(env, BETO), 'clubs', CLUB, 'members', BETO), {
      role: 'dono',
      updatedAt: serverTimestamp(),
    }))

    // Membro sai em batch (sem batch falha)
    const beto = aluno(env, BETO)
    await assertFails(deleteDoc(doc(beto, 'clubs', CLUB, 'members', BETO)))
    const leave = writeBatch(beto)
    leave.delete(doc(beto, 'clubs', CLUB, 'members', BETO))
    leave.delete(doc(beto, 'memberships', `${BETO}_${CLUB}`))
    await assertSucceeds(leave.commit())
    await assertFails(getDoc(doc(beto, 'clubs', CLUB)))

    // Dono não apaga a si mesmo, mas remove Ana em batch
    const joao = personal(env, JOAO)
    const selfRemove = writeBatch(joao)
    selfRemove.delete(doc(joao, 'clubs', CLUB, 'members', JOAO))
    selfRemove.delete(doc(joao, 'memberships', `${JOAO}_${CLUB}`))
    await assertFails(selfRemove.commit())

    const remove = writeBatch(joao)
    remove.delete(doc(joao, 'clubs', CLUB, 'members', ANA))
    remove.delete(doc(joao, 'memberships', `${ANA}_${CLUB}`))
    await assertSucceeds(remove.commit())
    await assertFails(getDoc(doc(aluno(env, ANA), 'clubs', CLUB)))
  })

  test('dono renomeia turma em batch com própria membership e convite aberto', async () => {
    const joao = personal(env, JOAO)
    const batch = writeBatch(joao)
    batch.update(doc(joao, 'clubs', CLUB), { name: 'Turma Ápice 7h', updatedAt: serverTimestamp() })
    batch.update(doc(joao, 'memberships', `${JOAO}_${CLUB}`), { clubName: 'Turma Ápice 7h' })
    batch.update(doc(joao, 'clubInvites', INV_OPEN), { clubName: 'Turma Ápice 7h' })
    await assertSucceeds(batch.commit())
  })
})

describe('turma: presença validada por sessão e privacidade', () => {
  test('membro grava presença de hoje e de ontem com sessão concluída dele', async () => {
    const today = todayKey()
    const yesterday = addDays(today, -1)
    const ana = aluno(env, ANA)
    await assertSucceeds(setDoc(
      doc(ana, 'clubs', CLUB, 'presence', `${today}_${ANA}`),
      newPresence(ANA, today, 'sDoneToday'),
    ))
    await assertSucceeds(setDoc(
      doc(ana, 'clubs', CLUB, 'presence', `${yesterday}_${ANA}`),
      newPresence(ANA, yesterday, 'sDoneYesterday'),
    ))
  })

  test('presença sem sessão real, sessão ativa, de outra pessoa, de outro dia ou de não-membro é recusada', async () => {
    const today = todayKey()
    const threeDaysAgo = addDays(today, -3)
    const ana = aluno(env, ANA)

    // Sem sessão real
    await assertFails(setDoc(
      doc(ana, 'clubs', CLUB, 'presence', `${today}_${ANA}`),
      newPresence(ANA, today, 'sessaoInexistente'),
    ))
    // Sessão ativa (não concluída)
    await assertFails(setDoc(
      doc(ana, 'clubs', CLUB, 'presence', `${today}_${ANA}`),
      newPresence(ANA, today, 'sActiveToday'),
    ))
    // Sessão de outra data (sessão é de ontem, presença diz hoje)
    await assertFails(setDoc(
      doc(ana, 'clubs', CLUB, 'presence', `${today}_${ANA}`),
      newPresence(ANA, today, 'sDoneYesterday'),
    ))
    // Fora da janela (3 dias atrás)
    await assertFails(setDoc(
      doc(ana, 'clubs', CLUB, 'presence', `${threeDaysAgo}_${ANA}`),
      newPresence(ANA, threeDaysAgo, 'sDoneOld'),
    ))
    // Sessão de outra pessoa (Beto tem sBetoToday, Ana tenta citar ou fingir uid Beto)
    await assertFails(setDoc(
      doc(ana, 'clubs', CLUB, 'presence', `${today}_${ANA}`),
      newPresence(ANA, today, 'sBetoToday'),
    ))
    await assertFails(setDoc(
      doc(ana, 'clubs', CLUB, 'presence', `${today}_${BETO}`),
      newPresence(BETO, today, 'sBetoToday'),
    ))
    // Não-membro (Beto não entrou na turma)
    await assertFails(setDoc(
      doc(aluno(env, BETO), 'clubs', CLUB, 'presence', `${today}_${BETO}`),
      newPresence(BETO, today, 'sBetoToday', { visible: false }),
    ))
  })

  test('presença de quem não está no ranking não é lida por outro membro', async () => {
    const today = todayKey()
    // Beto entra com showInRanking: false
    await assertSucceeds(joinClubBatch(aluno(env, BETO), { showInRanking: false }))
    const beto = aluno(env, BETO)
    const ana = aluno(env, ANA)

    // Beto não pode marcar visible: true estando fora do ranking e fora de desafio
    await assertFails(setDoc(
      doc(beto, 'clubs', CLUB, 'presence', `${today}_${BETO}`),
      newPresence(BETO, today, 'sBetoToday', { visible: true }),
    ))
    // Beto grava com visible: false
    await assertSucceeds(setDoc(
      doc(beto, 'clubs', CLUB, 'presence', `${today}_${BETO}`),
      newPresence(BETO, today, 'sBetoToday', { visible: false }),
    ))
    // Beto lê a própria presença
    await assertSucceeds(getDoc(doc(beto, 'clubs', CLUB, 'presence', `${today}_${BETO}`)))
    await assertSucceeds(getDocs(query(collection(beto, 'clubs', CLUB, 'presence'), where('uid', '==', BETO))))

    // Outro membro (Ana) e até o dono (João) NÃO leem a presença privada do Beto
    await assertFails(getDoc(doc(ana, 'clubs', CLUB, 'presence', `${today}_${BETO}`)))
    await assertFails(getDoc(doc(personal(env, JOAO), 'clubs', CLUB, 'presence', `${today}_${BETO}`)))
    // Consulta sem filtro de visibilidade falha
    await assertFails(getDocs(collection(ana, 'clubs', CLUB, 'presence')))
    // Consulta filtrada por visible == true funciona e não devolve Beto
    const visibleSnap = await assertSucceeds(getDocs(query(
      collection(ana, 'clubs', CLUB, 'presence'),
      where('visible', '==', true),
    )))
    expect(visibleSnap.docs.map((d) => d.data().uid)).not.toContain(BETO)

    // Beto ativa ranking e atualiza presença para visible: true em batch -> Ana passa a ler
    const turnOn = writeBatch(beto)
    turnOn.update(doc(beto, 'clubs', CLUB, 'members', BETO), { showInRanking: true, updatedAt: serverTimestamp() })
    turnOn.update(doc(beto, 'clubs', CLUB, 'presence', `${today}_${BETO}`), {
      visible: true,
      visibleChallengeId: null,
      updatedAt: serverTimestamp(),
    })
    await assertSucceeds(turnOn.commit())
    await assertSucceeds(getDoc(doc(ana, 'clubs', CLUB, 'presence', `${today}_${BETO}`)))

    // Beto não pode alterar sessionId, date nem apagar a presença
    await assertFails(updateDoc(doc(beto, 'clubs', CLUB, 'presence', `${today}_${BETO}`), {
      sessionId: 'outra',
      updatedAt: serverTimestamp(),
    }))
    await assertFails(deleteDoc(doc(beto, 'clubs', CLUB, 'presence', `${today}_${BETO}`)))

    // Beto desativa ranking e volta presença para visible: false -> Ana perde leitura
    const turnOff = writeBatch(beto)
    turnOff.update(doc(beto, 'clubs', CLUB, 'members', BETO), { showInRanking: false, updatedAt: serverTimestamp() })
    turnOff.update(doc(beto, 'clubs', CLUB, 'presence', `${today}_${BETO}`), {
      visible: false,
      visibleChallengeId: null,
      updatedAt: serverTimestamp(),
    })
    await assertSucceeds(turnOff.commit())
    await assertFails(getDoc(doc(ana, 'clubs', CLUB, 'presence', `${today}_${BETO}`)))
  })
})

describe('turma: desafio de 7 dias e entradas', () => {
  test('só o dono cria e encerra desafio', async () => {
    const today = todayKey()
    await assertFails(setDoc(
      doc(aluno(env, ANA), 'clubs', CLUB, 'challenges', 'ch-ana'),
      newChallenge(today, { createdBy: ANA, createdByName: ANA }),
    ))
    await assertFails(setDoc(
      doc(personal(env, PAULA), 'clubs', CLUB, 'challenges', 'ch-paula'),
      newChallenge(today, { createdBy: PAULA, createdByName: PAULA }),
    ))
    // Duração diferente de 7 dias falha
    await assertFails(setDoc(
      doc(personal(env, JOAO), 'clubs', CLUB, 'challenges', 'ch-curto'),
      newChallenge(today, { endDate: addDays(today, 3) }),
    ))

    await assertSucceeds(setDoc(doc(personal(env, JOAO), 'clubs', CLUB, 'challenges', 'ch-1'), newChallenge(today)))
    // Membro não encerra
    await assertFails(updateDoc(doc(aluno(env, ANA), 'clubs', CLUB, 'challenges', 'ch-1'), {
      status: 'encerrado',
      closedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }))
    // Dono encerra
    await assertSucceeds(updateDoc(doc(personal(env, JOAO), 'clubs', CLUB, 'challenges', 'ch-1'), {
      status: 'encerrado',
      closedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }))
    // Desafio encerrado não aceita entrada mesmo no 1º dia
    await assertFails(setDoc(doc(aluno(env, ANA), 'clubs', CLUB, 'challenges', 'ch-1', 'entries', ANA), {
      uid: ANA,
      name: ANA,
      photoURL: null,
      joinedAt: serverTimestamp(),
    }))
  })

  test('entrada no desafio até o fim do 2º dia funciona; depois do 2º dia ou encerrado falha', async () => {
    const today = todayKey()
    const yesterday = addDays(today, -1)
    const twoDaysAgo = addDays(today, -2)

    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      // Desafio começando ontem (hoje é o 2º dia -> entrada aberta)
      await setDoc(doc(db, 'clubs', CLUB, 'challenges', 'ch-dia2'), {
        title: 'No 2º dia',
        startDate: yesterday,
        endDate: addDays(yesterday, 6),
        joinDeadlineDate: today,
        status: 'ativo',
        createdBy: JOAO,
        createdByName: JOAO,
        createdAt: past,
        updatedAt: past,
        closedAt: null,
      })
      // Desafio começando há 2 dias (hoje já é o 3º dia -> entrada fechada!)
      await setDoc(doc(db, 'clubs', CLUB, 'challenges', 'ch-dia3'), {
        title: 'Já no 3º dia',
        startDate: twoDaysAgo,
        endDate: addDays(twoDaysAgo, 6),
        joinDeadlineDate: yesterday,
        status: 'ativo',
        createdBy: JOAO,
        createdByName: JOAO,
        createdAt: past,
        updatedAt: past,
        closedAt: null,
      })
    })

    const entryData = (uid) => ({ uid, name: uid, photoURL: null, joinedAt: serverTimestamp() })

    // No 2º dia: membro entra!
    await assertSucceeds(setDoc(doc(aluno(env, ANA), 'clubs', CLUB, 'challenges', 'ch-dia2', 'entries', ANA), entryData(ANA)))
    // Não-membro não entra
    await assertFails(setDoc(doc(aluno(env, BETO), 'clubs', CLUB, 'challenges', 'ch-dia2', 'entries', BETO), entryData(BETO)))
    // Depois do 2º dia (3º dia): recusado!
    await assertFails(setDoc(doc(aluno(env, ANA), 'clubs', CLUB, 'challenges', 'ch-dia3', 'entries', ANA), entryData(ANA)))

    // Membro fora do ranking (Beto) que entra no desafio pode tornar presença visível para o desafio em batch
    await assertSucceeds(joinClubBatch(aluno(env, BETO), { showInRanking: false }))
    const beto = aluno(env, BETO)
    const batch = writeBatch(beto)
    batch.set(doc(beto, 'clubs', CLUB, 'challenges', 'ch-dia2', 'entries', BETO), entryData(BETO))
    batch.set(
      doc(beto, 'clubs', CLUB, 'presence', `${today}_${BETO}`),
      newPresence(BETO, today, 'sBetoToday', { visible: true, visibleChallengeId: 'ch-dia2' }),
    )
    await assertSucceeds(batch.commit())
    await assertSucceeds(getDoc(doc(aluno(env, ANA), 'clubs', CLUB, 'presence', `${today}_${BETO}`)))
  })
})
