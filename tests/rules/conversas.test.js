// Regras da frente CONVERSAS: chat da turma, conversa privada personal-aluno, chatSettings e chatReads.
import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { ANA, BETO, JOAO, PAULA, aluno, createEnv, personal, seed } from './setup.js'

const CLUB = 'turma-manha'
const PAIR = `${JOAO}_${ANA}`
const NO_LINK_PAIR = `${PAULA}_${BETO}`
const PAST = Timestamp.fromDate(new Date('2026-12-10T10:00:00Z'))

function msg(authorUid, overrides = {}) {
  return {
    authorUid,
    authorName: authorUid === JOAO ? 'João Victor' : authorUid === ANA ? 'Ana Souza' : 'Beto Lima',
    text: 'Bora treinar hoje.',
    at: serverTimestamp(),
    ...overrides,
  }
}

function chatMeta(overrides = {}) {
  return {
    personalUid: JOAO,
    alunoUid: ANA,
    personalName: 'João Victor',
    alunoName: 'Ana Souza',
    lastMessageText: 'Bora treinar hoje.',
    lastMessageAuthorUid: ANA,
    lastMessageAuthorName: 'Ana Souza',
    lastMessageAt: serverTimestamp(),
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
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, `clubs/${CLUB}`), { name: 'Turma da manhã', ownerUid: JOAO, ownerName: 'João Victor', createdAt: PAST })
    await setDoc(doc(db, `clubs/${CLUB}/members/${JOAO}`), { uid: JOAO, name: 'João Victor', photoURL: null, role: 'dono', joinedAt: PAST })
    await setDoc(doc(db, `clubs/${CLUB}/members/${ANA}`), { uid: ANA, name: 'Ana Souza', photoURL: null, role: 'membro', joinedAt: PAST })
    await setDoc(doc(db, `memberships/${JOAO}_${CLUB}`), { uid: JOAO, clubId: CLUB, clubName: 'Turma da manhã', role: 'dono', joinedAt: PAST })
    await setDoc(doc(db, `memberships/${ANA}_${CLUB}`), { uid: ANA, clubId: CLUB, clubName: 'Turma da manhã', role: 'membro', joinedAt: PAST })
    await setDoc(doc(db, `clubs/${CLUB}/messages/m1`), { authorUid: ANA, authorName: 'Ana Souza', text: 'Oi turma!', at: PAST })
    await setDoc(doc(db, `clubs/${CLUB}/messages/m2`), { authorUid: JOAO, authorName: 'João Victor', text: 'Bom treino pessoal.', at: PAST })
  })
})

afterAll(async () => {
  await env?.cleanup()
})

describe('conversa da turma (clubs/{clubId}/messages)', () => {
  test('membro lê e escreve; não-membro e anônimo não leem nem escrevem', async () => {
    const anaDb = aluno(env, ANA)
    const joaoDb = personal(env, JOAO)
    const betoDb = aluno(env, BETO)
    const anonDb = env.unauthenticatedContext().firestore()

    await assertSucceeds(getDocs(query(collection(anaDb, `clubs/${CLUB}/messages`), orderBy('at', 'desc'))))
    await assertSucceeds(getDocs(collection(joaoDb, `clubs/${CLUB}/messages`)))
    await assertSucceeds(setDoc(doc(anaDb, `clubs/${CLUB}/messages/m3`), msg(ANA)))
    await assertSucceeds(setDoc(doc(joaoDb, `clubs/${CLUB}/messages/m4`), msg(JOAO)))

    await assertFails(getDocs(collection(betoDb, `clubs/${CLUB}/messages`)))
    await assertFails(getDoc(doc(betoDb, `clubs/${CLUB}/messages/m1`)))
    await assertFails(setDoc(doc(betoDb, `clubs/${CLUB}/messages/m5`), msg(BETO)))
    await assertFails(getDocs(collection(anonDb, `clubs/${CLUB}/messages`)))
    await assertFails(setDoc(doc(anonDb, `clubs/${CLUB}/messages/m6`), msg(ANA)))
  })

  test('autor falso, texto inválido, horário do cliente, campo extra e edição são recusados', async () => {
    const anaDb = aluno(env, ANA)
    const joaoDb = personal(env, JOAO)

    await assertFails(setDoc(doc(anaDb, `clubs/${CLUB}/messages/spoof`), msg(JOAO)))
    await assertFails(setDoc(doc(anaDb, `clubs/${CLUB}/messages/empty`), msg(ANA, { text: '' })))
    await assertFails(setDoc(doc(anaDb, `clubs/${CLUB}/messages/spaces`), msg(ANA, { text: '   \n\t  ' })))
    await assertFails(setDoc(doc(anaDb, `clubs/${CLUB}/messages/long`), msg(ANA, { text: 'a'.repeat(1001) })))
    await assertSucceeds(setDoc(doc(anaDb, `clubs/${CLUB}/messages/max`), msg(ANA, { text: 'a'.repeat(1000) })))
    await assertFails(setDoc(doc(anaDb, `clubs/${CLUB}/messages/noName`), msg(ANA, { authorName: '   ' })))
    await assertFails(setDoc(doc(anaDb, `clubs/${CLUB}/messages/clientAt`), msg(ANA, { at: Timestamp.now() })))
    await assertFails(setDoc(doc(anaDb, `clubs/${CLUB}/messages/extra`), msg(ANA, { pinned: true })))

    await assertFails(updateDoc(doc(anaDb, `clubs/${CLUB}/messages/m1`), { text: 'Editado' }))
    await assertFails(updateDoc(doc(joaoDb, `clubs/${CLUB}/messages/m1`), { text: 'Editado' }))
  })

  test('dono apaga mensagem de outro; membro apaga só a sua; não-membro não apaga', async () => {
    const anaDb = aluno(env, ANA)
    const joaoDb = personal(env, JOAO)
    const betoDb = aluno(env, BETO)

    // Membro não apaga mensagem do dono
    await assertFails(deleteDoc(doc(anaDb, `clubs/${CLUB}/messages/m2`)))
    // Não-membro não apaga nenhuma mensagem
    await assertFails(deleteDoc(doc(betoDb, `clubs/${CLUB}/messages/m1`)))
    // Dono apaga mensagem da Ana
    await assertSucceeds(deleteDoc(doc(joaoDb, `clubs/${CLUB}/messages/m1`)))
    // Membro cria e apaga a própria mensagem
    await assertSucceeds(setDoc(doc(anaDb, `clubs/${CLUB}/messages/mOwn`), msg(ANA)))
    await assertSucceeds(deleteDoc(doc(anaDb, `clubs/${CLUB}/messages/mOwn`)))
  })

  test('ex-membro não apaga mensagem antiga após sair da turma', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `clubs/${CLUB}/messages/mBeto`), {
        authorUid: BETO,
        authorName: 'Beto Lima',
        text: 'Mensagem antiga',
        at: PAST,
      })
    })
    await assertFails(deleteDoc(doc(aluno(env, BETO), `clubs/${CLUB}/messages/mBeto`)))
  })
})

describe('conversa privada (coachChats/{personalUid}_{alunoUid})', () => {
  test('com vínculo ativo, os dois leem, escrevem e apagam só a própria mensagem', async () => {
    const anaDb = aluno(env, ANA)
    const joaoDb = personal(env, JOAO)

    await assertSucceeds(setDoc(doc(anaDb, `coachChats/${PAIR}`), chatMeta()))
    await assertSucceeds(setDoc(doc(anaDb, `coachChats/${PAIR}/messages/p1`), msg(ANA)))
    await assertSucceeds(setDoc(doc(joaoDb, `coachChats/${PAIR}/messages/p2`), msg(JOAO)))

    await assertSucceeds(getDoc(doc(anaDb, `coachChats/${PAIR}`)))
    await assertSucceeds(getDoc(doc(joaoDb, `coachChats/${PAIR}`)))
    await assertSucceeds(getDocs(collection(anaDb, `coachChats/${PAIR}/messages`)))
    await assertSucceeds(getDocs(collection(joaoDb, `coachChats/${PAIR}/messages`)))

    await assertSucceeds(getDocs(query(collection(anaDb, 'coachChats'), where('alunoUid', '==', ANA))))
    await assertSucceeds(getDocs(query(collection(joaoDb, 'coachChats'), where('personalUid', '==', JOAO))))

    // Autor falso, edição e apagar mensagem do outro falham
    await assertFails(setDoc(doc(anaDb, `coachChats/${PAIR}/messages/spoof`), msg(JOAO)))
    await assertFails(updateDoc(doc(anaDb, `coachChats/${PAIR}/messages/p1`), { text: 'Editado' }))
    await assertFails(deleteDoc(doc(anaDb, `coachChats/${PAIR}/messages/p2`)))
    await assertFails(deleteDoc(doc(joaoDb, `coachChats/${PAIR}/messages/p1`)))
    await assertFails(deleteDoc(doc(joaoDb, `coachChats/${PAIR}`)))

    // Cada um apaga a própria mensagem enquanto o vínculo está ativo
    await assertSucceeds(deleteDoc(doc(anaDb, `coachChats/${PAIR}/messages/p1`)))
    await assertSucceeds(deleteDoc(doc(joaoDb, `coachChats/${PAIR}/messages/p2`)))
  })

  test('aluno sem vínculo ativo e terceiros não leem nem escrevem na conversa privada', async () => {
    const betoDb = aluno(env, BETO)
    const paulaDb = personal(env, PAULA)
    const anonDb = env.unauthenticatedContext().firestore()

    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `coachChats/${PAIR}`), { ...chatMeta(), lastMessageAt: PAST, updatedAt: PAST })
      await setDoc(doc(ctx.firestore(), `coachChats/${PAIR}/messages/p1`), { authorUid: ANA, authorName: 'Ana', text: 'Oi', at: PAST })
    })

    // Beto sem vínculo com Paula
    await assertFails(getDoc(doc(betoDb, `coachChats/${NO_LINK_PAIR}`)))
    await assertFails(getDocs(collection(betoDb, `coachChats/${NO_LINK_PAIR}/messages`)))
    await assertFails(setDoc(doc(betoDb, `coachChats/${NO_LINK_PAIR}/messages/m1`), msg(BETO)))
    await assertFails(setDoc(doc(paulaDb, `coachChats/${NO_LINK_PAIR}/messages/m1`), msg(PAULA)))

    // Terceiros tentando acessar joao_ana
    await assertFails(getDoc(doc(betoDb, `coachChats/${PAIR}`)))
    await assertFails(getDocs(collection(betoDb, `coachChats/${PAIR}/messages`)))
    await assertFails(setDoc(doc(betoDb, `coachChats/${PAIR}/messages/m2`), msg(BETO)))
    await assertFails(getDocs(collection(paulaDb, `coachChats/${PAIR}/messages`)))
    await assertFails(getDocs(query(collection(betoDb, 'coachChats'), where('alunoUid', '==', ANA))))
    await assertFails(getDocs(collection(anonDb, `coachChats/${PAIR}/messages`)))

    // Personal sem claim não escreve
    await assertFails(setDoc(doc(aluno(env, JOAO), `coachChats/${PAIR}/messages/noClaim`), msg(JOAO)))

    // PairId malformado
    await assertFails(getDocs(collection(betoDb, 'coachChats/invalido/messages')))
    await assertFails(setDoc(doc(betoDb, `coachChats/${BETO}_${BETO}/messages/self`), msg(BETO)))
  })

  test('vínculo pausado vira só leitura do histórico para os dois, sem escrever nem apagar', async () => {
    const anaDb = aluno(env, ANA)
    const joaoDb = personal(env, JOAO)

    await assertSucceeds(setDoc(doc(anaDb, `coachChats/${PAIR}`), chatMeta()))
    await assertSucceeds(setDoc(doc(anaDb, `coachChats/${PAIR}/messages/p1`), msg(ANA)))

    await assertSucceeds(updateDoc(doc(joaoDb, `coachLinks/${PAIR}`), { status: 'paused', updatedAt: serverTimestamp() }))

    await assertSucceeds(getDoc(doc(anaDb, `coachChats/${PAIR}`)))
    await assertSucceeds(getDoc(doc(joaoDb, `coachChats/${PAIR}`)))
    await assertSucceeds(getDocs(collection(anaDb, `coachChats/${PAIR}/messages`)))
    await assertSucceeds(getDocs(collection(joaoDb, `coachChats/${PAIR}/messages`)))

    await assertFails(setDoc(doc(anaDb, `coachChats/${PAIR}/messages/p2`), msg(ANA)))
    await assertFails(setDoc(doc(joaoDb, `coachChats/${PAIR}/messages/p3`), msg(JOAO)))
    await assertFails(setDoc(doc(anaDb, `coachChats/${PAIR}`), chatMeta()))
    await assertFails(deleteDoc(doc(anaDb, `coachChats/${PAIR}/messages/p1`)))
  })

  test('vínculo removido mantém histórico só leitura quando a conversa já existia', async () => {
    const anaDb = aluno(env, ANA)
    const joaoDb = personal(env, JOAO)

    await assertSucceeds(setDoc(doc(anaDb, `coachChats/${PAIR}`), chatMeta()))
    await assertSucceeds(setDoc(doc(anaDb, `coachChats/${PAIR}/messages/p1`), msg(ANA)))

    await assertSucceeds(deleteDoc(doc(anaDb, `coachLinks/${PAIR}`)))

    // Os dois continuam lendo o histórico
    await assertSucceeds(getDoc(doc(anaDb, `coachChats/${PAIR}`)))
    await assertSucceeds(getDoc(doc(joaoDb, `coachChats/${PAIR}`)))
    await assertSucceeds(getDocs(collection(anaDb, `coachChats/${PAIR}/messages`)))
    await assertSucceeds(getDocs(collection(joaoDb, `coachChats/${PAIR}/messages`)))

    // Nenhum dos dois escreve nem apaga; terceiro segue bloqueado
    await assertFails(setDoc(doc(anaDb, `coachChats/${PAIR}/messages/p2`), msg(ANA)))
    await assertFails(setDoc(doc(joaoDb, `coachChats/${PAIR}/messages/p3`), msg(JOAO)))
    await assertFails(deleteDoc(doc(anaDb, `coachChats/${PAIR}/messages/p1`)))
    await assertFails(getDocs(collection(aluno(env, BETO), `coachChats/${PAIR}/messages`)))
  })
})

describe('chatSettings/{personalUid}', () => {
  test('personal escreve e limpa o próprio horário; ninguém mais escreve; autenticados leem por get', async () => {
    const joaoDb = personal(env, JOAO)
    const paulaDb = personal(env, PAULA)
    const anaDb = aluno(env, ANA)
    const anonDb = env.unauthenticatedContext().firestore()

    await assertSucceeds(setDoc(doc(joaoDb, `chatSettings/${JOAO}`), {
      replyHours: 'Respondo de segunda a sexta, das 8h às 18h',
      updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(getDoc(doc(anaDb, `chatSettings/${JOAO}`)))
    await assertSucceeds(getDoc(doc(joaoDb, `chatSettings/${JOAO}`)))

    // List e anônimo recusados
    await assertFails(getDocs(collection(anaDb, 'chatSettings')))
    await assertFails(getDoc(doc(anonDb, `chatSettings/${JOAO}`)))

    // Outro personal, aluno e conta sem claim não escrevem
    await assertFails(setDoc(doc(paulaDb, `chatSettings/${JOAO}`), { replyHours: 'Outro', updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(anaDb, `chatSettings/${ANA}`), { replyHours: 'Sou aluna', updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(anaDb, `chatSettings/${JOAO}`), { replyHours: 'Invadido', updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(aluno(env, JOAO), `chatSettings/${JOAO}`), { replyHours: 'Sem claim', updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(paulaDb, `chatSettings/${JOAO}`)))

    // Validação de tamanho, timestamp e campo extra
    await assertFails(setDoc(doc(joaoDb, `chatSettings/${JOAO}`), { replyHours: 'x'.repeat(141), updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(joaoDb, `chatSettings/${JOAO}`), { replyHours: '8h às 18h', updatedAt: Timestamp.now() }))
    await assertFails(setDoc(doc(joaoDb, `chatSettings/${JOAO}`), { replyHours: '8h às 18h', extra: 1, updatedAt: serverTimestamp() }))

    // Limpar e apagar funcionam para o dono personal
    await assertSucceeds(setDoc(doc(joaoDb, `chatSettings/${JOAO}`), { replyHours: '', updatedAt: serverTimestamp() }))
    await assertSucceeds(deleteDoc(doc(joaoDb, `chatSettings/${JOAO}`)))
  })
})

describe('chatReads/{uid}', () => {
  test('cada conta lê e grava só as próprias marcações de leitura', async () => {
    const anaDb = aluno(env, ANA)
    const betoDb = aluno(env, BETO)

    await assertSucceeds(setDoc(doc(anaDb, `chatReads/${ANA}`), {
      chats: { [`turma-${CLUB}`]: 1766000000000 },
      updatedAt: serverTimestamp(),
    }, { merge: true }))
    await assertSucceeds(getDoc(doc(anaDb, `chatReads/${ANA}`)))

    await assertFails(getDoc(doc(betoDb, `chatReads/${ANA}`)))
    await assertFails(getDocs(collection(anaDb, 'chatReads')))
    await assertFails(setDoc(doc(betoDb, `chatReads/${ANA}`), { chats: {}, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(anaDb, `chatReads/${ANA}`), { chats: {}, updatedAt: Timestamp.now() }))
    await assertFails(setDoc(doc(anaDb, `chatReads/${ANA}`), { chats: {}, extra: true, updatedAt: serverTimestamp() }))
    await assertSucceeds(deleteDoc(doc(anaDb, `chatReads/${ANA}`)))
  })
})
