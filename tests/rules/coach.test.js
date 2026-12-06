import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getCountFromServer,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import {
  ANA,
  BETO,
  EXPIRED,
  JOAO,
  JOAO_OPEN,
  OPEN,
  PAULA,
  REVOKED,
  USED,
  aluno,
  createEnv,
  newInvite,
  newLink,
  newProgram,
  personal,
  seed,
  token,
} from './setup.js'

let env

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
})

afterAll(async () => {
  await env?.cleanup()
})

const DAY = 24 * 60 * 60 * 1000
const NEW = token('novoConvite')

// Aceite como o app faz: cria o vínculo e marca o convite usado no mesmo batch.
function accept(db, {
  personalUid, alunoId, inviteToken, linkId = `${personalUid}_${alunoId}`,
  link = {}, invite = {}, withLink = true, withInvite = true,
}) {
  const batch = writeBatch(db)
  if (withLink) {
    batch.set(doc(db, 'coachLinks', linkId), newLink(personalUid, alunoId, inviteToken, link))
  }
  if (withInvite) {
    batch.update(doc(db, 'invites', inviteToken), { status: 'used', usedBy: alunoId, ...invite })
  }
  return batch.commit()
}

describe('personal e aluno', () => {
  test('personal sem vínculo não lê o aluno', async () => {
    const db = personal(env, PAULA)
    await assertFails(getDoc(doc(db, 'users', ANA)))
    await assertFails(getDoc(doc(db, 'users', ANA, 'foodLogs', 'f1')))
  })

  test('personal com convite aberto ainda não aceito não lê o aluno', async () => {
    await assertFails(getDoc(doc(personal(env, PAULA), 'users', BETO)))
  })

  test('personal com vínculo ativo lê o perfil e os dados do aluno', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(getDoc(doc(db, 'users', ANA)))
    await assertSucceeds(getDoc(doc(db, 'users', ANA, 'foodLogs', 'f1')))
    await assertSucceeds(getDocs(collection(db, 'users', ANA, 'programs')))
  })

  test('personal ativo escreve em programs e goals, mas não em foodLogs', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(setDoc(doc(db, 'users', ANA, 'programs', 'p2'), newProgram(JOAO, { name: 'Força B' })))
    await assertSucceeds(setDoc(doc(db, 'users', ANA, 'goals', 'nutrition'), { kcal: 2200 }))
    await assertFails(setDoc(doc(db, 'users', ANA, 'foodLogs', 'f9'), { kcal: 100 }))
    await assertFails(deleteDoc(doc(db, 'users', ANA, 'foodLogs', 'f1')))
  })

  test('personal ativo não edita o perfil do aluno', async () => {
    await assertFails(updateDoc(doc(personal(env, JOAO), 'users', ANA), { name: 'Outro', updatedAt: serverTimestamp() }))
  })

  test('vínculo ativo não vale sem a claim de personal', async () => {
    // Mesmo uid do João, mas token sem role (papel revogado)
    await assertFails(getDoc(doc(aluno(env, JOAO), 'users', ANA)))
  })

  test('vínculo ativo do João não abre o Beto', async () => {
    await assertFails(getDoc(doc(personal(env, JOAO), 'users', BETO)))
  })

  test('um vínculo restaurado só vale quando identifica as duas partes', async () => {
    const alunoId = 'perfil-ainda-a-criar'
    const perfil = doc(personal(env, JOAO), 'users', alunoId)
    const vinculo = { status: 'active', personalUid: JOAO, alunoId }
    const restaurar = (dados) => env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'coachLinks', `${JOAO}_${alunoId}`), dados),
    )
    await restaurar(vinculo)
    expect((await assertSucceeds(getDocFromServer(perfil))).exists()).toBe(false)
    for (const campo of ['personalUid', 'alunoId']) {
      await restaurar({ ...vinculo, [campo]: 'cadastro-desatualizado' })
      await assertFails(getDocFromServer(perfil))
    }
  })
})

describe('invites: criar', () => {
  test('personal cria convite, com ou sem nota', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(setDoc(doc(db, 'invites', NEW), newInvite(JOAO, { note: 'Carla, da turma das 7h' })))
    await assertSucceeds(setDoc(doc(db, 'invites', token('semNota')), newInvite(JOAO)))
    const withoutNote = newInvite(JOAO)
    delete withoutNote.note
    await assertSucceeds(setDoc(doc(db, 'invites', token('semCampoNota')), withoutNote))
  })

  test('aluno não cria convite', async () => {
    await assertFails(setDoc(doc(aluno(env, ANA), 'invites', NEW), newInvite(ANA)))
  })

  test('convite que vence depois de 7 dias falha', async () => {
    const db = personal(env, JOAO)
    const tooLong = Timestamp.fromMillis(Date.now() + 7 * DAY + 60 * 60 * 1000)
    await assertFails(setDoc(doc(db, 'invites', NEW), newInvite(JOAO, { expiresAt: tooLong })))
  })

  test('convite já vencido, com data de criação do cliente ou nascendo usado falha', async () => {
    const db = personal(env, JOAO)
    const ref = doc(db, 'invites', NEW)
    await assertFails(setDoc(ref, newInvite(JOAO, { expiresAt: Timestamp.fromMillis(Date.now() - 1000) })))
    await assertFails(setDoc(ref, newInvite(JOAO, { createdAt: Timestamp.now() })))
    await assertFails(setDoc(ref, newInvite(JOAO, { status: 'used', usedBy: ANA })))
    await assertFails(setDoc(ref, newInvite(JOAO, { usedBy: ANA })))
  })

  test('personal não cria convite em nome de outro, com nota longa, campo extra ou token fraco', async () => {
    const db = personal(env, JOAO)
    await assertFails(setDoc(doc(db, 'invites', NEW), newInvite(PAULA)))
    await assertFails(setDoc(doc(db, 'invites', NEW), newInvite(JOAO, { note: 'x'.repeat(81) })))
    await assertFails(setDoc(doc(db, 'invites', NEW), newInvite(JOAO, { alunoId: ANA })))
    await assertFails(setDoc(doc(db, 'invites', NEW), newInvite(JOAO, { personalName: '' })))
    await assertFails(setDoc(doc(db, 'invites', 'curto'), newInvite(JOAO)))
    await assertFails(setDoc(doc(db, 'invites', token('com.ponto')), newInvite(JOAO)))
  })
})

describe('invites: ler', () => {
  test('aluno lê convite pelo token, mas não lista', async () => {
    const db = aluno(env, BETO)
    await assertSucceeds(getDoc(doc(db, 'invites', OPEN)))
    await assertSucceeds(getDoc(doc(db, 'invites', token('naoExiste'))))
    await assertFails(getDocs(collection(db, 'invites')))
    await assertFails(getDocs(query(collection(db, 'invites'), where('personalUid', '==', PAULA))))
    await assertFails(getDocs(query(collection(db, 'invites'), where('status', '==', 'open'))))
  })

  test('personal lista só os próprios convites', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(
      getDocs(query(collection(db, 'invites'), where('personalUid', '==', JOAO), where('status', '==', 'open'))),
    )
    await assertFails(getDocs(query(collection(db, 'invites'), where('personalUid', '==', PAULA))))
    await assertFails(getDocs(collection(db, 'invites')))
  })

  test('anônimo não lê convite', async () => {
    const anon = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anon, 'invites', OPEN)))
  })
})

describe('invites: aceitar', () => {
  test('aluno aceita convite válido e passa a ser lido pelo personal', async () => {
    await assertFails(getDoc(doc(personal(env, PAULA), 'users', BETO)))
    await assertSucceeds(accept(aluno(env, BETO), { personalUid: PAULA, alunoId: BETO, inviteToken: OPEN }))
    await assertSucceeds(getDoc(doc(personal(env, PAULA), 'users', BETO)))
    await assertSucceeds(getDoc(doc(personal(env, PAULA), 'users', BETO, 'foodLogs', 'f1')))
  })

  test('aceitar sem marcar o convite usado falha', async () => {
    await assertFails(
      accept(aluno(env, BETO), { personalUid: PAULA, alunoId: BETO, inviteToken: OPEN, withInvite: false }),
    )
  })

  test('marcar o convite usado sem criar o vínculo falha', async () => {
    await assertFails(
      accept(aluno(env, BETO), { personalUid: PAULA, alunoId: BETO, inviteToken: OPEN, withLink: false }),
    )
  })

  test('aceitar convite expirado, revogado ou já usado falha', async () => {
    const db = aluno(env, BETO)
    for (const inviteToken of [EXPIRED, REVOKED, USED]) {
      await assertFails(accept(db, { personalUid: PAULA, alunoId: BETO, inviteToken }))
    }
  })

  test('aluno não cria vínculo com personal diferente do convite', async () => {
    // Token da Paula, vínculo com o João
    await assertFails(accept(aluno(env, BETO), { personalUid: JOAO, alunoId: BETO, inviteToken: OPEN }))
  })

  test('aluno não aceita em nome de outro nem marca usado por outro', async () => {
    const db = aluno(env, BETO)
    await assertFails(accept(db, { personalUid: PAULA, alunoId: ANA, inviteToken: OPEN }))
    await assertFails(accept(db, { personalUid: PAULA, alunoId: BETO, inviteToken: OPEN, invite: { usedBy: ANA } }))
  })

  test('personal não aceita o próprio convite', async () => {
    await assertFails(accept(personal(env, PAULA), { personalUid: PAULA, alunoId: PAULA, inviteToken: OPEN }))
  })

  test('vínculo nasce ativo, com o nome real do aluno e o nome do convite', async () => {
    const db = aluno(env, BETO)
    const base = { personalUid: PAULA, alunoId: BETO, inviteToken: OPEN }
    await assertFails(accept(db, { ...base, link: { status: 'paused' } }))
    await assertFails(accept(db, { ...base, link: { alunoName: 'Outro nome' } }))
    await assertFails(accept(db, { ...base, link: { alunoName: 'a'.repeat(81) } }))
    await assertFails(accept(db, { ...base, linkId: 'praxis_teste' }))
    await assertFails(accept(db, { ...base, link: { personalName: 'Fulano' } }))
    await assertFails(accept(db, { ...base, link: { xp: 10 } }))
    await assertFails(accept(db, { ...base, link: { createdAt: Timestamp.now() } }))
    await assertSucceeds(accept(db, base))
  })

  test('mesmo convite não vale duas vezes', async () => {
    await assertSucceeds(accept(aluno(env, BETO), { personalUid: PAULA, alunoId: BETO, inviteToken: OPEN }))
    await assertFails(accept(aluno(env, ANA), { personalUid: PAULA, alunoId: ANA, inviteToken: OPEN }))
  })

  test('quem já tem vínculo com o personal não aceita outro convite dele', async () => {
    // Ana já treina com o João: o vínculo já existe, então o batch vira update e falha
    await assertFails(accept(aluno(env, ANA), { personalUid: JOAO, alunoId: ANA, inviteToken: JOAO_OPEN }))
  })

  test('personal não cria mais vínculo pelo lado dele', async () => {
    const db = personal(env, JOAO)
    await assertFails(setDoc(doc(db, 'coachLinks', `${JOAO}_${BETO}`), newLink(JOAO, BETO, JOAO_OPEN)))
    await assertFails(
      setDoc(doc(db, 'coachLinks', `${JOAO}_${BETO}`), newLink(JOAO, BETO, JOAO_OPEN, { status: 'invited' })),
    )
  })
})

describe('invites: revogar e apagar', () => {
  test('personal revoga convite e o aluno não aceita mais', async () => {
    await assertSucceeds(updateDoc(doc(personal(env, PAULA), 'invites', OPEN), { status: 'revoked' }))
    await assertFails(accept(aluno(env, BETO), { personalUid: PAULA, alunoId: BETO, inviteToken: OPEN }))
  })

  test('aluno não revoga, outro personal não revoga, dono não reabre', async () => {
    await assertFails(updateDoc(doc(aluno(env, BETO), 'invites', OPEN), { status: 'revoked' }))
    await assertFails(updateDoc(doc(personal(env, JOAO), 'invites', OPEN), { status: 'revoked' }))
    await assertFails(updateDoc(doc(personal(env, PAULA), 'invites', REVOKED), { status: 'open' }))
    await assertFails(updateDoc(doc(personal(env, PAULA), 'invites', OPEN), { status: 'revoked', note: 'x' }))
  })

  test('dono apaga o próprio convite; aluno e outro personal não', async () => {
    await assertFails(deleteDoc(doc(aluno(env, BETO), 'invites', OPEN)))
    await assertFails(deleteDoc(doc(personal(env, JOAO), 'invites', OPEN)))
    await assertSucceeds(deleteDoc(doc(personal(env, PAULA), 'invites', OPEN)))
  })
})

describe('coachLinks', () => {
  test('contagem de ativos respeita personal, status e não varre outros vínculos', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'coachLinks', `${JOAO}_${BETO}`), {
      personalUid: JOAO, alunoId: BETO, status: 'paused',
    }))
    const db = personal(env, JOAO)
    const own = query(collection(db, 'coachLinks'), where('personalUid', '==', JOAO), where('status', '==', 'active'))
    expect((await assertSucceeds(getCountFromServer(own))).data().count).toBe(1)
    await assertFails(getCountFromServer(query(collection(db, 'coachLinks'), where('personalUid', '==', PAULA))))
    await assertFails(getCountFromServer(query(collection(db, 'coachLinks'), where('status', '==', 'active'))))
  })

  test('os dois lados leem o vínculo, terceiro não', async () => {
    await assertSucceeds(getDoc(doc(personal(env, JOAO), 'coachLinks', `${JOAO}_${ANA}`)))
    await assertSucceeds(getDoc(doc(aluno(env, ANA), 'coachLinks', `${JOAO}_${ANA}`)))
    await assertFails(getDoc(doc(aluno(env, BETO), 'coachLinks', `${JOAO}_${ANA}`)))
    await assertFails(getDoc(doc(personal(env, PAULA), 'coachLinks', `${JOAO}_${ANA}`)))
  })

  test('personal lista só os próprios vínculos; aluno lista só os dele', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(getDocs(query(collection(db, 'coachLinks'), where('personalUid', '==', JOAO))))
    await assertFails(getDocs(collection(db, 'coachLinks')))
    await assertFails(getDocs(query(collection(db, 'coachLinks'), where('personalUid', '==', PAULA))))
    await assertSucceeds(getDocs(query(collection(aluno(env, ANA), 'coachLinks'), where('alunoId', '==', ANA))))
    await assertFails(getDocs(query(collection(aluno(env, BETO), 'coachLinks'), where('alunoId', '==', ANA))))
  })

  test('consultar vínculo que não existe só se o id te cita', async () => {
    await assertSucceeds(getDoc(doc(personal(env, JOAO), 'coachLinks', `${JOAO}_${BETO}`)))
    await assertFails(getDoc(doc(aluno(env, ANA), 'coachLinks', `${PAULA}_${'carla'}`)))
  })

  test('personal pausa e, pausado, não lê o aluno; retoma e volta a ler', async () => {
    const ref = doc(personal(env, JOAO), 'coachLinks', `${JOAO}_${ANA}`)
    await assertSucceeds(updateDoc(ref, { status: 'paused', updatedAt: serverTimestamp() }))
    await assertFails(getDoc(doc(personal(env, JOAO), 'users', ANA)))
    await assertFails(getDoc(doc(personal(env, JOAO), 'users', ANA, 'foodLogs', 'f1')))
    await assertSucceeds(updateDoc(ref, { status: 'active', updatedAt: serverTimestamp() }))
    await assertSucceeds(getDoc(doc(personal(env, JOAO), 'users', ANA)))
  })

  test('personal não muda outro campo nem status inválido', async () => {
    const ref = doc(personal(env, JOAO), 'coachLinks', `${JOAO}_${ANA}`)
    await assertFails(updateDoc(ref, { status: 'invited', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { alunoName: 'Outra', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { status: 'paused' }))
  })

  test('aluno não pausa nem reativa o vínculo', async () => {
    const ref = doc(aluno(env, ANA), 'coachLinks', `${JOAO}_${ANA}`)
    await assertFails(updateDoc(ref, { status: 'paused', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { status: 'active', updatedAt: serverTimestamp() }))
  })

  test('aluno sai do vínculo e o personal deixa de ler', async () => {
    await assertSucceeds(deleteDoc(doc(aluno(env, ANA), 'coachLinks', `${JOAO}_${ANA}`)))
    await assertFails(getDoc(doc(personal(env, JOAO), 'users', ANA)))
  })

  test('aluno não apaga vínculo de outro', async () => {
    await assertFails(deleteDoc(doc(aluno(env, BETO), 'coachLinks', `${JOAO}_${ANA}`)))
  })

  test('personal remove o próprio vínculo, não o de outro', async () => {
    await assertFails(deleteDoc(doc(personal(env, PAULA), 'coachLinks', `${JOAO}_${ANA}`)))
    await assertSucceeds(deleteDoc(doc(personal(env, JOAO), 'coachLinks', `${JOAO}_${ANA}`)))
  })
})
