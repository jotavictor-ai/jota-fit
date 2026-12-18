// Regras da frente SOCIAL: profiles, follows, social/{authorUid}/posts e moderação (ocultar post) pelo João.
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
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
} from 'firebase/firestore'
import { ANA, BETO, JOAO, PAULA, aluno, createEnv, personal } from './setup.js'

const CARLA = 'carla'
const DANI = 'dani'

const past = Timestamp.fromDate(new Date('2026-12-10T10:00:00Z'))

const appOwner = (env) =>
  env.authenticatedContext('dono', { email: 'joaovs.goncalves1@gmail.com', email_verified: true }).firestore()

const unverifiedOwner = (env) =>
  env.authenticatedContext('dono-nao-verificado', { email: 'joaovs.goncalves1@gmail.com', email_verified: false }).firestore()

function socialProfile(name, isPrivate = true, overrides = {}) {
  return {
    name,
    nameLower: name.toLowerCase(),
    photoURL: null,
    private: isPrivate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

function followPayload(follower, followerName, target, targetName, status, overrides = {}) {
  return {
    follower,
    target,
    status,
    followerName,
    followerPhotoURL: null,
    targetName,
    targetPhotoURL: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

function workoutPost(authorUid, authorName, overrides = {}) {
  return {
    kind: 'workout',
    authorUid,
    authorName,
    authorPhotoURL: null,
    sessionId: 'sessao-1',
    workoutName: 'Treino A · Empurrar',
    date: '2026-12-18',
    durationSec: 3120,
    sets: 16,
    reps: 142,
    volumeKg: 4280,
    prCount: 2,
    prHighlight: 'Supino reto: 60 kg',
    muscles: ['chest', 'triceps'],
    caption: 'Treino firme hoje.',
    hidden: false,
    createdAt: serverTimestamp(),
    ...overrides,
  }
}

describe('regras da frente SOCIAL', () => {
  let env

  beforeAll(async () => {
    env = await createEnv()
  })

  beforeEach(async () => {
    await env.clearFirestore()
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      // Ana: perfil aberto; Beto: perfil aberto; Carla: perfil fechado; Dani: nunca entrou no feed.
      await setDoc(doc(db, `profiles/${ANA}`), socialProfile('Ana Souza', false, { createdAt: past, updatedAt: past }))
      await setDoc(doc(db, `profiles/${BETO}`), socialProfile('Beto Lima', false, { createdAt: past, updatedAt: past }))
      await setDoc(doc(db, `profiles/${CARLA}`), socialProfile('Carla Dias', true, { createdAt: past, updatedAt: past }))

      // Treinos que existem de verdade (o post precisa citar uma sessão da conta do autor).
      for (const [uid, id] of [[ANA, 'sessao-1'], [ANA, 'sessao_2'], [BETO, 'sessao-1'], [CARLA, 'sessao-1'], [DANI, 'sessao-1']]) {
        await setDoc(doc(db, `users/${uid}/sessions/${id}`), { status: 'done', date: '2026-12-17' })
      }

      // Posts iniciais de Ana (aberto) e Carla (fechado).
      await setDoc(doc(db, `social/${ANA}/posts/p-ana`), workoutPost(ANA, 'Ana Souza', { createdAt: past }))
      await setDoc(doc(db, `social/${CARLA}/posts/p-carla`), workoutPost(CARLA, 'Carla Dias', { createdAt: past }))
    })
  })

  afterAll(async () => env?.cleanup())

  test('perfis sociais: criação, edição, exclusão, busca de abertos e recusa de campos extras', async () => {
    const dani = aluno(env, DANI)
    const anon = env.unauthenticatedContext().firestore()

    // Anônimo não lê nem lista.
    await assertFails(getDoc(doc(anon, `profiles/${ANA}`)))
    await assertFails(getDocs(query(collection(anon, 'profiles'), where('private', '==', false))))

    // Dani cria o próprio perfil fechado, mas não pode criar com campo extra ou em nome de outro.
    await assertFails(setDoc(doc(dani, `profiles/${DANI}`), socialProfile('Dani', true, { weightKg: 65 })))
    await assertFails(setDoc(doc(dani, `profiles/${BETO}`), socialProfile('Outro', false)))
    await assertSucceeds(setDoc(doc(dani, `profiles/${DANI}`), socialProfile('Dani Costa', true)))

    // Dono atualiza privacidade e nome; outro não altera nem apaga.
    await assertFails(updateDoc(doc(aluno(env, BETO), `profiles/${DANI}`), { private: false, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(dani, `profiles/${DANI}`), { private: false, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(aluno(env, BETO), `profiles/${DANI}`)))

    // Busca entre perfis abertos passa; listar fechados ou coleção inteira falha.
    const openSnap = await assertSucceeds(
      getDocs(query(collection(dani, 'profiles'), where('private', '==', false), orderBy('nameLower'), limit(10))),
    )
    expect(openSnap.docs.map((d) => d.id)).toContain(ANA)
    expect(openSnap.docs.map((d) => d.id)).not.toContain(CARLA)
    await assertFails(getDocs(collection(dani, 'profiles')))
    await assertFails(getDocs(query(collection(dani, 'profiles'), where('private', '==', true))))

    // Dono pode apagar o próprio perfil (sair do feed).
    await assertSucceeds(deleteDoc(doc(dani, `profiles/${DANI}`)))
  })

  test('seguir: perfil aberto aceita na hora; fechado nasce pendente e só o dono aceita', async () => {
    const ana = aluno(env, ANA)
    const beto = aluno(env, BETO)
    const carla = aluno(env, CARLA)
    const dani = aluno(env, DANI)

    // Quem nunca entrou no feed (Dani) não consegue seguir.
    await assertFails(setDoc(doc(dani, `follows/${DANI}_${ANA}`), followPayload(DANI, 'Dani', ANA, 'Ana Souza', 'accepted')))

    // Não pode seguir a si mesmo.
    await assertFails(setDoc(doc(ana, `follows/${ANA}_${ANA}`), followPayload(ANA, 'Ana Souza', ANA, 'Ana Souza', 'accepted')))

    // Perfil aberto: Beto segue Ana já como accepted (pending é recusado em perfil aberto).
    await assertFails(setDoc(doc(beto, `follows/${BETO}_${ANA}`), followPayload(BETO, 'Beto Lima', ANA, 'Ana Souza', 'pending')))
    await assertSucceeds(setDoc(doc(beto, `follows/${BETO}_${ANA}`), followPayload(BETO, 'Beto Lima', ANA, 'Ana Souza', 'accepted')))

    // Perfil fechado: Ana pede para seguir Carla (tentar accepted direto falha!).
    await assertFails(setDoc(doc(ana, `follows/${ANA}_${CARLA}`), followPayload(ANA, 'Ana Souza', CARLA, 'Carla Dias', 'accepted')))
    await assertSucceeds(setDoc(doc(ana, `follows/${ANA}_${CARLA}`), followPayload(ANA, 'Ana Souza', CARLA, 'Carla Dias', 'pending')))

    // Terceiro (Beto) não lê o vínculo Ana->Carla; Ana não pode se autoaceitar.
    await assertFails(getDoc(doc(beto, `follows/${ANA}_${CARLA}`)))
    await assertFails(updateDoc(doc(ana, `follows/${ANA}_${CARLA}`), { status: 'accepted', updatedAt: serverTimestamp() }))

    // Carla aceita o pedido de Ana.
    await assertSucceeds(updateDoc(doc(carla, `follows/${ANA}_${CARLA}`), { status: 'accepted', updatedAt: serverTimestamp() }))

    // Ambos conseguem desfazer (deixar de seguir ou remover seguidor); terceiro não.
    await assertFails(deleteDoc(doc(beto, `follows/${ANA}_${CARLA}`)))
    await assertSucceeds(deleteDoc(doc(carla, `follows/${ANA}_${CARLA}`)))
  })

  test('leitura de posts: fechado bloqueia estranho e pendente; aceito e aberto leem (get e query do feed)', async () => {
    const ana = aluno(env, ANA)
    const beto = aluno(env, BETO)
    const carla = aluno(env, CARLA)

    const feedQuery = (db, authorUid) =>
      query(collection(db, 'social', authorUid, 'posts'), where('hidden', '==', false), orderBy('createdAt', 'desc'), limit(10))

    // Perfil aberto (Ana): Beto lê por get e por query do feed sem precisar seguir.
    await assertSucceeds(getDoc(doc(beto, `social/${ANA}/posts/p-ana`)))
    const openFeed = await assertSucceeds(getDocs(feedQuery(beto, ANA)))
    expect(openFeed.size).toBe(1)

    // Perfil fechado (Carla): Ana NÃO lê nem por get nem por query antes de seguir.
    await assertFails(getDoc(doc(ana, `social/${CARLA}/posts/p-carla`)))
    await assertFails(getDocs(feedQuery(ana, CARLA)))

    // Ana manda pedido pendente: CONTINUA sem ler os posts de Carla.
    await assertSucceeds(setDoc(doc(ana, `follows/${ANA}_${CARLA}`), followPayload(ANA, 'Ana Souza', CARLA, 'Carla Dias', 'pending')))
    await assertFails(getDoc(doc(ana, `social/${CARLA}/posts/p-carla`)))
    await assertFails(getDocs(feedQuery(ana, CARLA)))

    // Carla aceita o pedido: agora Ana lê por get e pela query do feed.
    await assertSucceeds(updateDoc(doc(carla, `follows/${ANA}_${CARLA}`), { status: 'accepted', updatedAt: serverTimestamp() }))
    await assertSucceeds(getDoc(doc(ana, `social/${CARLA}/posts/p-carla`)))
    const closedFeed = await assertSucceeds(getDocs(feedQuery(ana, CARLA)))
    expect(closedFeed.size).toBe(1)

    // Sem filtro hidden == false a query do feed é recusada para não-moderador.
    await assertFails(getDocs(collection(ana, 'social', CARLA, 'posts')))

    // Autor lê o próprio post e pode checar post inexistente (PublishWorkoutCard).
    await assertSucceeds(getDoc(doc(carla, `social/${CARLA}/posts/p-carla`)))
    const missing = await assertSucceeds(getDoc(doc(carla, `social/${CARLA}/posts/ainda-nao-publicado`)))
    expect(missing.exists()).toBe(false)
    await assertFails(getDoc(doc(ana, `social/${CARLA}/posts/ainda-nao-publicado`)))
  })

  test('bloqueio: bloqueado não segue, não lê perfil nem posts (mesmo aberto ou com follow prévio)', async () => {
    const ana = aluno(env, ANA)
    const beto = aluno(env, BETO)

    // Ana (aberta) bloqueia Beto.
    await assertSucceeds(setDoc(doc(ana, `blocks/${ANA}_${BETO}`), { blocker: ANA, blocked: BETO, at: serverTimestamp() }))

    // Beto não consegue seguir Ana.
    await assertFails(setDoc(doc(beto, `follows/${BETO}_${ANA}`), followPayload(BETO, 'Beto Lima', ANA, 'Ana Souza', 'accepted')))

    // Beto não lê o perfil direto nem os posts de Ana (nem get, nem query do feed).
    await assertFails(getDoc(doc(beto, `profiles/${ANA}`)))
    await assertFails(getDoc(doc(beto, `social/${ANA}/posts/p-ana`)))
    await assertFails(
      getDocs(query(collection(beto, 'social', ANA, 'posts'), where('hidden', '==', false), orderBy('createdAt', 'desc'), limit(10))),
    )

    // Mesmo se um follow antigo existisse no banco, o bloqueio barra leitura de post.
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `follows/${BETO}_${ANA}`), followPayload(BETO, 'Beto Lima', ANA, 'Ana Souza', 'accepted', { createdAt: past, updatedAt: past }))
    })
    await assertFails(getDoc(doc(beto, `social/${ANA}/posts/p-ana`)))

    // Ana ainda pode ler o perfil de Beto para exibir na lista "Bloqueados" e desbloquear.
    await assertSucceeds(getDoc(doc(ana, `profiles/${BETO}`)))
  })

  test('publicação, exclusão e lista fechada de campos (recusa saúde, peso corporal, comida e foto)', async () => {
    const ana = aluno(env, ANA)
    const beto = aluno(env, BETO)
    const dani = aluno(env, DANI)

    // Quem nunca entrou no feed não publica.
    await assertFails(setDoc(doc(dani, `social/${DANI}/posts/p1`), workoutPost(DANI, 'Dani')))

    // Post válido passa.
    await assertSucceeds(setDoc(doc(ana, `social/${ANA}/posts/w_sessao_2`), workoutPost(ANA, 'Ana Souza', { sessionId: 'sessao_2' })))
    // Card de treino inventado (sessão que não existe na conta) é recusado.
    await assertFails(setDoc(doc(ana, `social/${ANA}/posts/w_inventada`), workoutPost(ANA, 'Ana Souza', { sessionId: 'inventada' })))

    // Campos de saúde/comida/medida/foto são recusados pela lista fechada.
    const forbiddenFields = [
      { weightKg: 78.5 },
      { bodyWeight: 78.5 },
      { kcal: 2100 },
      { food: 'Arroz e frango' },
      { photo: 'https://exemplo.com/foto.jpg' },
      { imageUrl: 'data:image/png;base64,abc' },
      { measurements: { waistCm: 80 } },
      { waistCm: 80 },
      { hidden: true },
      { caption: 'a'.repeat(281) },
      { muscles: ['chest', 'inventado'] },
    ]
    for (let i = 0; i < forbiddenFields.length; i += 1) {
      await assertFails(setDoc(doc(ana, `social/${ANA}/posts/bad_${i}`), workoutPost(ANA, 'Ana Souza', forbiddenFields[i])))
    }

    // Outro usuário não publica nem apaga post de Ana; Ana apaga o próprio post.
    await assertFails(setDoc(doc(beto, `social/${ANA}/posts/intruso`), workoutPost(ANA, 'Ana Souza')))
    await assertFails(deleteDoc(doc(beto, `social/${ANA}/posts/p-ana`)))
    await assertSucceeds(deleteDoc(doc(ana, `social/${ANA}/posts/p-ana`)))
  })

  test('moderação: só o João (e-mail verificado) oculta post; post ocultado some para todos os demais', async () => {
    const ana = aluno(env, ANA)
    const beto = aluno(env, BETO)
    const coach = personal(env, JOAO)
    const paula = personal(env, PAULA)
    const joaoOwner = appOwner(env)
    const joaoUnverified = unverifiedOwner(env)

    // Autor, outro aluno, personal comum e e-mail do João sem verificação NÃO conseguem ocultar.
    for (const db of [ana, beto, coach, paula, joaoUnverified]) {
      await assertFails(updateDoc(doc(db, `social/${ANA}/posts/p-ana`), { hidden: true, hiddenAt: serverTimestamp() }))
    }

    // João verificado não pode alterar legenda/conteúdo do post, só hidden/hiddenAt.
    await assertFails(updateDoc(doc(joaoOwner, `social/${ANA}/posts/p-ana`), { caption: 'alterado', hidden: true }))

    // João verificado oculta o post.
    await assertSucceeds(updateDoc(doc(joaoOwner, `social/${ANA}/posts/p-ana`), { hidden: true, hiddenAt: serverTimestamp() }))

    // Depois de ocultado, nem Beto (perfil aberto) nem a própria Ana conseguem ler por get.
    await assertFails(getDoc(doc(beto, `social/${ANA}/posts/p-ana`)))
    await assertFails(getDoc(doc(ana, `social/${ANA}/posts/p-ana`)))

    // A query do feed (where hidden == false) continua passando sem erro, apenas sem retornar o post ocultado.
    const snap = await assertSucceeds(
      getDocs(query(collection(beto, 'social', ANA, 'posts'), where('hidden', '==', false), orderBy('createdAt', 'desc'), limit(10))),
    )
    expect(snap.size).toBe(0)

    // João ainda consegue ler o post ocultado para auditoria e reexibir se necessário.
    const modSnap = await assertSucceeds(getDoc(doc(joaoOwner, `social/${ANA}/posts/p-ana`)))
    expect(modSnap.data().hidden).toBe(true)
    await assertSucceeds(updateDoc(doc(joaoOwner, `social/${ANA}/posts/p-ana`), { hidden: false, hiddenAt: null }))
    await assertSucceeds(getDoc(doc(beto, `social/${ANA}/posts/p-ana`)))
  })
})
