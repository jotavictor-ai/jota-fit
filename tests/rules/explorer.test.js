// Regras do Explorer: users/{uid}/explorer/entrada e explorerStats/{docId}.
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { ANA, BETO, JOAO, PAULA, PROJECT_ID, aluno, createEnv, personal, seed } from './setup.js'

const VALID_QUIZ = {
  goal: 'parada-de-mao',
  start: {
    'empurrar-frente': 'flexao',
    'puxar-vertical': 'dead-hang',
    core: 'prancha',
    agachamento: 'agachamento',
  },
  answers: { flexoes: 8, barras: 0, prancha: 40, agachamentos: 20 },
  at: '2026-12-16T14:02:00.000Z',
}

function validEntry(overrides = {}) {
  return {
    channel: 'qr',
    page: 'teste',
    campaign: 'apice',
    originAt: '2026-12-16T14:00:00.000Z',
    quiz: VALID_QUIZ,
    createdAt: serverTimestamp(),
    ...overrides,
  }
}

// Data do dia no fuso de Fortaleza: a regra só aceita contagem de hoje (folga de um dia).
const TODAY = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10)

function statDoc(overrides = {}) {
  const data = {
    date: TODAY,
    event: 'visita',
    page: 'teste',
    channel: 'qr',
    count: 1,
    ...overrides,
  }
  const hasCampaign = Object.hasOwn(data, 'campaign') && data.campaign !== undefined
  const baseId = `${data.date}_${data.event}_${data.page}_${data.channel}`
  const id = hasCampaign ? `${baseId}_${data.campaign}` : baseId
  return { id, data }
}

describe('regras do Explorer (users/{uid}/explorer e explorerStats)', () => {
  let env

  beforeAll(async () => {
    env = await createEnv()
  })

  afterAll(async () => {
    await env?.cleanup()
  })

  beforeEach(async () => {
    await env.clearFirestore()
    await seed(env)
  })

  describe('users/{uid}/explorer/{docId}', () => {
    test('dono cria entrada com origem + teste, só origem ou só teste, e lê o próprio doc', async () => {
      const anaDb = aluno(env, ANA)
      const anaRef = doc(anaDb, 'users', ANA, 'explorer', 'entrada')
      await assertSucceeds(setDoc(anaRef, validEntry()))
      const snap = await assertSucceeds(getDoc(anaRef))
      expect(snap.exists()).toBe(true)
      expect(snap.data().channel).toBe('qr')

      const betoDb = aluno(env, BETO)
      await assertSucceeds(setDoc(doc(betoDb, 'users', BETO, 'explorer', 'entrada'), validEntry({ quiz: null, campaign: null })))

      const joaoDb = personal(env, JOAO)
      await assertSucceeds(setDoc(doc(joaoDb, 'users', JOAO, 'explorer', 'entrada'), validEntry({
        channel: null, page: null, campaign: null, originAt: null,
      })))
    })

    test('ninguém além do dono lê ou cria (outro aluno, personal ativo, personal sem vínculo, anônimo)', async () => {
      await assertSucceeds(setDoc(doc(aluno(env, ANA), 'users', ANA, 'explorer', 'entrada'), validEntry()))

      const others = [
        aluno(env, BETO),
        personal(env, JOAO), // personal com vínculo ativo também NÃO lê entrada
        personal(env, PAULA),
        env.unauthenticatedContext().firestore(),
      ]
      for (const db of others) {
        await assertFails(getDoc(doc(db, 'users', ANA, 'explorer', 'entrada')))
        await assertFails(setDoc(doc(db, 'users', 'carla', 'explorer', 'entrada'), validEntry()))
      }
    })

    test('não permite update quando já tem quiz, nem delete, nem docId diferente de entrada', async () => {
      const anaDb = aluno(env, ANA)
      const ref = doc(anaDb, 'users', ANA, 'explorer', 'entrada')
      await assertSucceeds(setDoc(ref, validEntry()))

      const otherQuiz = { ...VALID_QUIZ, goal: 'barra', at: '2026-12-17T10:00:00.000Z' }
      await assertFails(updateDoc(ref, { channel: 'google' }))
      await assertFails(updateDoc(ref, { quiz: null }))
      await assertFails(updateDoc(ref, { quiz: otherQuiz }))
      await assertFails(setDoc(ref, validEntry({ channel: 'instagram' })))
      await assertFails(deleteDoc(ref))

      await assertFails(setDoc(doc(anaDb, 'users', ANA, 'explorer', 'outro'), validEntry()))
      await assertFails(setDoc(doc(anaDb, 'users', ANA, 'explorer', 'praxis_teste'), validEntry()))
    })

    test('dono com entrada só de origem pode acrescentar quiz válido uma única vez, sem mudar mais nada', async () => {
      const anaDb = aluno(env, ANA)
      const ref = doc(anaDb, 'users', ANA, 'explorer', 'entrada')
      await assertSucceeds(setDoc(ref, validEntry({ quiz: null, channel: 'google', page: 'hub', campaign: null })))

      // Negativos antes de gravar: quiz inválido, null, mexer na origem/createdAt ou campo extra
      await assertFails(updateDoc(ref, { quiz: null }))
      await assertFails(updateDoc(ref, { quiz: { ...VALID_QUIZ, goal: 'front-lever' } }))
      await assertFails(updateDoc(ref, { quiz: { ...VALID_QUIZ, answers: { ...VALID_QUIZ.answers, flexoes: 201 } } }))
      await assertFails(updateDoc(ref, { quiz: { ...VALID_QUIZ, start: { 'empurrar-frente': 'flexao' } } }))
      await assertFails(updateDoc(ref, { quiz: { ...VALID_QUIZ, extra: true } }))
      await assertFails(updateDoc(ref, { quiz: VALID_QUIZ, channel: 'instagram' }))
      await assertFails(updateDoc(ref, { quiz: VALID_QUIZ, page: 'inicio' }))
      await assertFails(updateDoc(ref, { quiz: VALID_QUIZ, campaign: 'apice' }))
      await assertFails(updateDoc(ref, { quiz: VALID_QUIZ, originAt: '2026-12-17T00:00:00.000Z' }))
      await assertFails(updateDoc(ref, { quiz: VALID_QUIZ, createdAt: serverTimestamp() }))
      await assertFails(updateDoc(ref, { quiz: VALID_QUIZ, extra: 'nao' }))

      // Negativos: outro usuário, personal ativo, personal sem vínculo e anônimo não podem acrescentar quiz
      for (const db of [
        aluno(env, BETO),
        personal(env, JOAO),
        personal(env, PAULA),
        env.unauthenticatedContext().firestore(),
      ]) {
        await assertFails(updateDoc(doc(db, 'users', ANA, 'explorer', 'entrada'), { quiz: VALID_QUIZ }))
      }

      // Positivo: dono acrescenta quiz válido preservando a origem original
      await assertSucceeds(updateDoc(ref, { quiz: VALID_QUIZ }))
      const snap = await assertSucceeds(getDoc(ref))
      expect(snap.data().channel).toBe('google')
      expect(snap.data().page).toBe('hub')
      expect(snap.data().quiz).toEqual(VALID_QUIZ)

      // Negativo depois: não permite sobrescrever nem remover o quiz já gravado
      await assertFails(updateDoc(ref, { quiz: { ...VALID_QUIZ, goal: 'muscle-up' } }))
      await assertFails(updateDoc(ref, { quiz: null }))
    })

    test('rejeita campos extras, enums fora, teto excedido, origem inconsistente e createdAt forjado', async () => {
      const anaDb = aluno(env, ANA)
      const ref = doc(anaDb, 'users', ANA, 'explorer', 'entrada')

      const invalids = [
        validEntry({ extra: 'nao' }),
        validEntry({ channel: 'tiktok' }),
        validEntry({ page: 'Pagina_Invalida' }),
        validEntry({ page: 'a'.repeat(61) }),
        validEntry({ campaign: 'espaco invalido' }),
        // campaign sem channel
        validEntry({ channel: null, page: null, originAt: null, campaign: 'apice' }),
        // tudo nulo (nem origem nem quiz)
        validEntry({ channel: null, page: null, campaign: null, originAt: null, quiz: null }),
        // quiz inválido
        validEntry({ quiz: { ...VALID_QUIZ, goal: 'front-lever' } }),
        validEntry({ quiz: { ...VALID_QUIZ, answers: { ...VALID_QUIZ.answers, flexoes: 201 } } }),
        validEntry({ quiz: { ...VALID_QUIZ, answers: { ...VALID_QUIZ.answers, barras: -1 } } }),
        validEntry({ quiz: { ...VALID_QUIZ, answers: { ...VALID_QUIZ.answers, prancha: 1801 } } }),
        validEntry({ quiz: { ...VALID_QUIZ, answers: { ...VALID_QUIZ.answers, agachamentos: 501 } } }),
        validEntry({ quiz: { ...VALID_QUIZ, start: { 'empurrar-frente': 'flexao' } } }),
        validEntry({ quiz: { ...VALID_QUIZ, start: { ...VALID_QUIZ.start, core: 'INVALID_ID' } } }),
        // createdAt não é serverTimestamp
        validEntry({ createdAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')) }),
      ]
      for (const payload of invalids) {
        await assertFails(setDoc(ref, payload))
      }
    })
  })

  describe('explorerStats/{docId}', () => {
    test('anônimo cria com count 1 e soma exatamente 1', async () => {
      const anonDb = env.unauthenticatedContext().firestore()
      const { id, data } = statDoc()
      const ref = doc(anonDb, 'explorerStats', id)

      await assertSucceeds(setDoc(ref, data))
      await assertSucceeds(updateDoc(ref, { count: increment(1) }))
      await assertSucceeds(setDoc(ref, { ...data, count: increment(1) }, { merge: true }))

      await env.withSecurityRulesDisabled(async (ctx) => {
        const snap = await getDoc(doc(ctx.firestore(), 'explorerStats', id))
        expect(snap.data().count).toBe(3)
      })
    })

    test('aceita o POST REST documents:commit exato do contrato 6 do FROZEN e bloqueia abuso', async () => {
      const host = process.env.FIRESTORE_EMULATOR_HOST
      expect(host).toBeTruthy()
      const docId = `${TODAY}_teste_teste_qr`
      const commitUrl = `http://${host}/v1/projects/${PROJECT_ID}/databases/(default)/documents:commit`

      const makeBody = (delta, fields = {
        date: { stringValue: TODAY },
        event: { stringValue: 'teste' },
        page: { stringValue: 'teste' },
        channel: { stringValue: 'qr' },
      }) => ({
        writes: [
          {
            update: {
              name: `projects/${PROJECT_ID}/databases/(default)/documents/explorerStats/${docId}`,
              fields,
            },
            updateMask: { fieldPaths: Object.keys(fields) },
            updateTransforms: [
              { fieldPath: 'count', increment: { integerValue: String(delta) } },
            ],
          },
        ],
      })

      // 1ª chamada: cria com count 1
      const r1 = await fetch(commitUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(makeBody(1)),
      })
      expect(r1.status).toBe(200)

      // 2ª chamada: soma exatamente 1 (count -> 2)
      const r2 = await fetch(commitUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(makeBody(1)),
      })
      expect(r2.status).toBe(200)

      // Soma 2 negada
      const rBadInc = await fetch(commitUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(makeBody(2)),
      })
      expect(rBadInc.status).toBe(403)

      // Trocar outro campo negado
      const rBadField = await fetch(commitUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(makeBody(1, {
          date: { stringValue: TODAY },
          event: { stringValue: 'teste' },
          page: { stringValue: 'teste' },
          channel: { stringValue: 'instagram' },
        })),
      })
      expect(rBadField.status).toBe(403)

      await env.withSecurityRulesDisabled(async (ctx) => {
        const snap = await getDoc(doc(ctx.firestore(), 'explorerStats', docId))
        expect(snap.data().count).toBe(2)
      })
    })

    test('nega somar 2, criar com != 1, mudar outro campo, id que não bate e enums fora', async () => {
      const anonDb = env.unauthenticatedContext().firestore()
      const { id, data } = statDoc({ event: 'clique', page: 'skill-parada-de-mao-livre', channel: 'instagram' })
      const ref = doc(anonDb, 'explorerStats', id)

      // Criar com count != 1 negado
      await assertFails(setDoc(ref, { ...data, count: 2 }))
      await assertFails(setDoc(ref, { ...data, count: 0 }))
      await assertFails(setDoc(ref, { ...data, count: -1 }))

      // Cria válido com 1
      await assertSucceeds(setDoc(ref, data))

      // Somar 2, subtrair 1 ou manter igual negado
      await assertFails(updateDoc(ref, { count: increment(2) }))
      await assertFails(updateDoc(ref, { count: increment(-1) }))
      await assertFails(updateDoc(ref, { count: 1 }))

      // Mudar outro campo ou incluir campo extra negado
      await assertFails(updateDoc(ref, { count: increment(1), channel: 'google' }))
      await assertFails(updateDoc(ref, { count: increment(1), extra: 'x' }))

      // Id que não bate com os campos negado
      await assertFails(setDoc(doc(anonDb, 'explorerStats', '2026-12-16_visita_inicio_google'), data))

      // Enums e formatos fora negados
      for (const bad of [
        statDoc({ event: 'compra' }),
        statDoc({ channel: 'tiktok' }),
        statDoc({ date: '2026-13-01' }),
        statDoc({ date: 'hoje' }),
        // Só a data de hoje (folga de um dia): data antiga ou futura não abre documento novo.
        statDoc({ date: '2020-01-01' }),
        statDoc({ date: '2099-12-31' }),
        statDoc({ page: 'Page_Maiuscula' }),
        statDoc({ page: 'a'.repeat(61) }),
      ]) {
        await assertFails(setDoc(doc(anonDb, 'explorerStats', bad.id), bad.data))
      }
    })

    test('aceita campaign no canal qr com docId sufixado e nega formatos ou canais inválidos', async () => {
      const anonDb = env.unauthenticatedContext().firestore()
      const maxSlug = 'a'.repeat(40)

      // Positivos: qr + apice (e slug no limite de 40 caracteres)
      for (const campaign of ['apice', 'demo-2026', maxSlug]) {
        const { id, data } = statDoc({ page: 'hub', channel: 'qr', campaign })
        const ref = doc(anonDb, 'explorerStats', id)
        await assertSucceeds(setDoc(ref, data))
        await assertSucceeds(updateDoc(ref, { count: increment(1) }))
        await assertSucceeds(setDoc(ref, { ...data, count: increment(1) }, { merge: true }))
        await env.withSecurityRulesDisabled(async (ctx) => {
          const snap = await getDoc(doc(ctx.firestore(), 'explorerStats', id))
          expect(snap.data().count).toBe(3)
          expect(snap.data().campaign).toBe(campaign)
        })
      }

      // Positivo via REST documents:commit com campaign
      const host = process.env.FIRESTORE_EMULATOR_HOST
      const restDocId = `${TODAY}_clique_hub_qr_apice`
      const commitUrl = `http://${host}/v1/projects/${PROJECT_ID}/databases/(default)/documents:commit`
      const restBody = {
        writes: [
          {
            update: {
              name: `projects/${PROJECT_ID}/databases/(default)/documents/explorerStats/${restDocId}`,
              fields: {
                date: { stringValue: TODAY },
                event: { stringValue: 'clique' },
                page: { stringValue: 'hub' },
                channel: { stringValue: 'qr' },
                campaign: { stringValue: 'apice' },
              },
            },
            updateMask: { fieldPaths: ['date', 'event', 'page', 'channel', 'campaign'] },
            updateTransforms: [{ fieldPath: 'count', increment: { integerValue: '1' } }],
          },
        ],
      }
      expect((await fetch(commitUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(restBody) })).status).toBe(200)
      expect((await fetch(commitUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(restBody) })).status).toBe(200)

      // Negativos: campanha em canal que não é qr
      for (const channel of ['google', 'instagram', 'direto', 'outro']) {
        const bad = statDoc({ channel, campaign: 'apice' })
        await assertFails(setDoc(doc(anonDb, 'explorerStats', bad.id), bad.data))
      }

      // Negativos: campanha inválida (maiúscula, underscore, espaço, hífen na ponta, duplo hífen, vazia, >40, null)
      for (const campaign of ['Apice', 'apice_1', 'apice 1', '-apice', 'apice-', 'a--b', '', 'a'.repeat(41), null]) {
        const bad = statDoc({ channel: 'qr', campaign })
        await assertFails(setDoc(doc(anonDb, 'explorerStats', bad.id), bad.data))
      }

      // Negativos: docId que não bate com campaign
      const withCamp = statDoc({ page: 'inicio', channel: 'qr', campaign: 'apice' })
      await assertFails(setDoc(doc(anonDb, 'explorerStats', `${TODAY}_visita_inicio_qr`), withCamp.data))
      await assertFails(setDoc(doc(anonDb, 'explorerStats', `${TODAY}_visita_inicio_qr_outra`), withCamp.data))
      const withoutCamp = statDoc({ page: 'inicio', channel: 'qr' })
      await assertFails(setDoc(doc(anonDb, 'explorerStats', `${TODAY}_visita_inicio_qr_apice`), withoutCamp.data))

      // Negativo: trocar ou remover campaign em update
      const existingId = `${TODAY}_visita_hub_qr_apice`
      await assertFails(updateDoc(doc(anonDb, 'explorerStats', existingId), { count: increment(1), campaign: 'outra' }))
    })

    test('aceita evento conta (com e sem campaign no qr) seguindo a regra de criar com 1 ou somar 1', async () => {
      const anaDb = aluno(env, ANA)

      // Sem campaign (google), usando setDoc(..., { merge: true }) + increment(1) como o app faz
      const googleFields = { date: TODAY, event: 'conta', page: 'hub', channel: 'google' }
      const googleRef = doc(anaDb, 'explorerStats', `${TODAY}_conta_hub_google`)
      await assertSucceeds(setDoc(googleRef, { ...googleFields, count: increment(1) }, { merge: true }))
      await assertSucceeds(setDoc(googleRef, { ...googleFields, count: increment(1) }, { merge: true }))
      await assertFails(setDoc(googleRef, { ...googleFields, count: increment(2) }, { merge: true }))

      // Com campaign no qr (apice)
      const qrFields = { date: TODAY, event: 'conta', page: 'teste', channel: 'qr', campaign: 'apice' }
      const qrRef = doc(anaDb, 'explorerStats', `${TODAY}_conta_teste_qr_apice`)
      await assertSucceeds(setDoc(qrRef, { ...qrFields, count: increment(1) }, { merge: true }))
      await assertSucceeds(setDoc(qrRef, { ...qrFields, count: increment(1) }, { merge: true }))

      // Criar com count != 1 ou campaign fora de qr negado
      await assertFails(setDoc(doc(anaDb, 'explorerStats', `${TODAY}_conta_inicio_direto`), {
        date: TODAY, event: 'conta', page: 'inicio', channel: 'direto', count: 2,
      }))
      await assertFails(setDoc(doc(anaDb, 'explorerStats', `${TODAY}_conta_inicio_google_apice`), {
        date: TODAY, event: 'conta', page: 'inicio', channel: 'google', campaign: 'apice', count: 1,
      }))

      await env.withSecurityRulesDisabled(async (ctx) => {
        const gSnap = await getDoc(doc(ctx.firestore(), 'explorerStats', `${TODAY}_conta_hub_google`))
        const qSnap = await getDoc(doc(ctx.firestore(), 'explorerStats', `${TODAY}_conta_teste_qr_apice`))
        expect(gSnap.data().count).toBe(2)
        expect(qSnap.data().count).toBe(2)
        expect(qSnap.data().campaign).toBe('apice')
      })
    })

    test('só o João com e-mail verificado lê explorerStats; outros e anônimo não leem; ninguém apaga', async () => {
      const { id, data } = statDoc({ page: 'hub', channel: 'qr', campaign: 'apice' })
      await assertSucceeds(setDoc(doc(env.unauthenticatedContext().firestore(), 'explorerStats', id), data))

      // João com e-mail verificado: lê documento e consulta por data, mas não apaga
      const joaoDono = env.authenticatedContext('joao-dono', {
        email: 'joaovs.goncalves1@gmail.com',
        email_verified: true,
      }).firestore()
      const snap = await assertSucceeds(getDoc(doc(joaoDono, 'explorerStats', id)))
      expect(snap.exists()).toBe(true)
      expect(snap.data().campaign).toBe('apice')

      const listSnap = await assertSucceeds(getDocs(query(collection(joaoDono, 'explorerStats'), where('date', '>=', TODAY))))
      expect(listSnap.size).toBe(1)
      await assertFails(deleteDoc(doc(joaoDono, 'explorerStats', id)))

      // Bloqueados para leitura e exclusão: anônimo, aluno, personal de outro e-mail, outro usuário verificado e João sem verificação
      const blocked = [
        env.unauthenticatedContext().firestore(),
        aluno(env, ANA),
        personal(env, JOAO),
        env.authenticatedContext('outro-verificado', { email: 'outro@gmail.com', email_verified: true, role: 'personal' }).firestore(),
        env.authenticatedContext('joao-sem-verif', { email: 'joaovs.goncalves1@gmail.com', email_verified: false }).firestore(),
        env.authenticatedContext('joao-sem-claim', { email: 'joaovs.goncalves1@gmail.com' }).firestore(),
      ]
      for (const db of blocked) {
        await assertFails(getDoc(doc(db, 'explorerStats', id)))
        await assertFails(getDocs(collection(db, 'explorerStats')))
        await assertFails(getDocs(query(collection(db, 'explorerStats'), where('date', '>=', TODAY))))
        await assertFails(deleteDoc(doc(db, 'explorerStats', id)))
      }
    })
  })
})
