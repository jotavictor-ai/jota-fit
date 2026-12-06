import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { deleteDoc, deleteField, doc, FieldPath, getDoc, getDocFromServer, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore'
import {
  ANA,
  BETO,
  JOAO,
  PAULA,
  TODAY,
  YESTERDAY,
  aluno,
  conqueredEntry,
  createEnv,
  newLink,
  personal,
  seed,
  seedSkills,
  skillAttempt,
  skillEntry,
  skillProgressData,
  token,
} from './setup.js'

// Fase 11: árvore de skills. Um documento por pessoa (users/{uid}/skills/progress): o dono grava uma skill por vez
// (merge só na entrada dela, com `lastSkill` dizendo qual mudou) e nunca se valida; o personal com vínculo ativo lê
// e só grava `validatedBy` (quem, nome do perfil, hora do servidor) numa skill já conquistada, ou desfaz a própria.

let env

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  await seedSkills(env)
})

afterAll(async () => {
  await env?.cleanup()
})

const progressRef = (db, owner = ANA, id = 'progress') => doc(db, 'users', owner, 'skills', id)

// Como o app grava: merge só na skill que mudou (status, melhor marca, tentativas, data da conquista), o resumo
// (xp e nível) e o ponteiro lastSkill.
function writeSkill(db, { owner = ANA, id, entry, xp = 70, level = 2, extra = {} }) {
  return setDoc(progressRef(db, owner), { skills: { [id]: entry }, xp, level, lastSkill: id, updatedAt: serverTimestamp(), ...extra }, { merge: true })
}

// Como o painel do personal grava: só o campo validatedBy da skill (ou deleteField para desfazer).
function validateLikeApp(db, { owner = ANA, id, value, lastSkill = id }) {
  return updateDoc(progressRef(db, owner), new FieldPath('skills', id, 'validatedBy'), value, 'lastSkill', lastSkill, 'updatedAt', serverTimestamp())
}

const joaoValidation = (overrides = {}) => ({ uid: JOAO, name: JOAO, at: serverTimestamp(), ...overrides })

async function pauseJoaoAndAna() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'coachLinks', `${JOAO}_${ANA}`), { status: 'paused' })
  })
}

async function stored(owner = ANA) {
  let data
  await env.withSecurityRulesDisabled(async (ctx) => {
    data = (await getDoc(doc(ctx.firestore(), 'users', owner, 'skills', 'progress'))).data()
  })
  return data
}

describe('skills/progress: o dono', () => {
  test('a primeira tentativa cria o documento (merge, como o app) e o dono lê', async () => {
    const db = aluno(env, BETO)
    await assertSucceeds(writeSkill(db, { owner: BETO, id: 'dead-hang', entry: skillEntry({ best: { value: 20, sets: 1, unit: 's', date: TODAY } }), xp: 0, level: 1 }))
    const snap = await assertSucceeds(getDoc(progressRef(db, BETO)))
    expect(snap.data().skills['dead-hang'].status).toBe('em_progresso')
  })

  test('nova tentativa, conquista e desfazer a conquista: uma skill por gravação', async () => {
    const db = aluno(env, ANA)
    const attempts = [skillAttempt(), skillAttempt({ value: 10 })]
    await assertSucceeds(writeSkill(db, { id: 'l-sit', entry: { status: 'em_progresso', best: { value: 10, sets: 3, unit: 's', date: TODAY }, attempts } }))
    await assertSucceeds(writeSkill(db, { id: 'l-sit', entry: { status: 'conquistada', achievedAt: TODAY }, xp: 105 }))
    expect((await stored()).skills['l-sit']).toMatchObject({ status: 'conquistada', achievedAt: TODAY, attempts })
    await assertSucceeds(writeSkill(db, { id: 'l-sit', entry: { status: 'em_progresso', achievedAt: deleteField() } }))
    expect((await stored()).skills['l-sit'].achievedAt).toBeUndefined()
    // Apagar a entrada inteira (todas as tentativas apagadas) também é uma skill só.
    await assertSucceeds(writeSkill(db, { id: 'l-sit', entry: deleteField() }))
  })

  test('entrada da skill: status da lista, conquista com data, até 20 tentativas, melhor marca no formato', async () => {
    const db = aluno(env, ANA)
    const best = (overrides) => ({ value: 10, sets: 3, unit: 's', date: TODAY, ...overrides })
    for (const entry of [
      skillEntry({ status: 'dominada' }),
      skillEntry({ status: 'conquistada' }),
      skillEntry({ achievedAt: TODAY }),
      conqueredEntry({ achievedAt: '14/10/2026' }),
      skillEntry({ attempts: Array.from({ length: 21 }, () => skillAttempt()) }),
      skillEntry({ attempts: 'muitas' }),
      skillEntry({ best: best({ unit: 'kg' }) }),
      skillEntry({ best: best({ value: 0 }) }),
      skillEntry({ best: best({ value: 3601 }) }),
      skillEntry({ best: best({ value: 2.5 }) }),
      skillEntry({ best: best({ sets: 21 }) }),
      skillEntry({ best: best({ date: 'ontem' }) }),
      skillEntry({ best: { ...best(), nota: 'limpo' } }),
      skillEntry({ nota: 'joelho doeu' }),
    ]) {
      await assertFails(writeSkill(db, { id: 'manna', entry }))
    }
    await assertSucceeds(writeSkill(db, { id: 'manna', entry: skillEntry({ attempts: Array.from({ length: 20 }, () => skillAttempt()), best: best({ value: 3600, sets: 20 }) }) }))
    await assertSucceeds(writeSkill(db, { id: 'v-sit', entry: skillEntry({ best: null, attempts: [] }) }))
    await assertSucceeds(writeSkill(db, { id: 'pistol', entry: conqueredEntry({ best: best({ unit: 'reps', value: 5, sets: 1 }) }) }))
  })

  test('documento: chaves fechadas, todas presentes, xp e nível em faixa, lastSkill no formato, updatedAt do servidor', async () => {
    const db = aluno(env, BETO)
    const ref = progressRef(db, BETO)
    await assertFails(setDoc(ref, skillProgressData({ ranking: 1 })))
    await assertFails(setDoc(ref, skillProgressData({ updatedAt: Timestamp.now() })))
    for (const key of ['skills', 'xp', 'level', 'lastSkill', 'updatedAt']) {
      const missing = skillProgressData()
      delete missing[key]
      await assertFails(setDoc(ref, missing))
    }
    for (const bad of [{ xp: -1 }, { xp: '0' }, { xp: 2.5 }, { xp: 100001 }, { level: 0 }, { level: 1.5 }, { level: 101 }, { level: '2' }, { skills: [] }]) {
      await assertFails(setDoc(ref, skillProgressData(bad)))
    }
    for (const lastSkill of ['Frog Stand', 'x'.repeat(49), 'frog_stand', '-frog']) {
      await assertFails(setDoc(ref, skillProgressData({ lastSkill, skills: { [lastSkill]: skillEntry() } })))
    }
    await assertFails(setDoc(ref, skillProgressData({ lastSkill: '', skills: {} })))
    await assertFails(setDoc(ref, skillProgressData({ lastSkill: 7, skills: {} })))
    await assertSucceeds(setDoc(ref, skillProgressData()))
    // Atualizar sem updatedAt do servidor também falha.
    await assertFails(setDoc(ref, { skills: { 'l-sit': skillEntry({ attempts: [] }) }, lastSkill: 'l-sit', updatedAt: Timestamp.now() }, { merge: true }))
  })

  test('o primeiro registro sem conquista começa com zero XP', async () => {
    const ref = progressRef(aluno(env, BETO), BETO)
    await assertFails(setDoc(ref, skillProgressData({ xp: 10 })))
    await assertSucceeds(setDoc(ref, skillProgressData()))
  })

  test('uma entrada removida fica ausente do mapa, inclusive em um documento vazio', async () => {
    const ref = progressRef(aluno(env, BETO), BETO)
    const lastSkill = 'registro-de-teste'
    await assertSucceeds(setDoc(ref, skillProgressData({ lastSkill, skills: {} })))
    await assertFails(setDoc(ref, skillProgressData({ lastSkill, skills: { [lastSkill]: null } })))
  })

  test('desfazer a única conquista remove seus pontos, inclusive ao apagar a entrada', async () => {
    const db = aluno(env, BETO)
    const ref = progressRef(db, BETO)
    await assertSucceeds(setDoc(ref, skillProgressData({ skills: { 'l-sit': conqueredEntry() }, xp: 35 })))
    for (const skills of [{ 'l-sit': skillEntry() }, {}]) {
      await assertFails(setDoc(ref, skillProgressData({ skills, xp: 35 })))
    }
    await assertSucceeds(setDoc(ref, skillProgressData({ skills: {} })))
  })

  test('o nível gravado pelo dono acompanha os limites de XP do modelo', async () => {
    const db = aluno(env, ANA)
    const registrar = (xp, level) => writeSkill(db, { id: 'l-sit', entry: skillEntry(), xp, level })
    await assertFails(registrar(70, 1))
    await assertFails(registrar(49, 2))
    await assertSucceeds(registrar(70, 2))
  })

  test('repetir a mesma tentativa preserva o resumo já salvo', async () => {
    const db = aluno(env, ANA)
    const entry = (await stored()).skills['l-sit']
    await assertSucceeds(writeSkill(db, { id: 'l-sit', entry }))
    await assertFails(writeSkill(db, { id: 'l-sit', entry, xp: 35, level: 1 }))
  })

  test.each([['shoulder-stand', 10, 50, 2], ['parada-livre-30', 30, 150, 3]])(
    'a primeira conquista de %s pode atingir o início de um nível', async (id, value, xp, level) => {
      const marca = { value, sets: 1, date: TODAY }
      const entry = conqueredEntry({ achievedAt: TODAY, best: { ...marca, unit: 's' }, attempts: [marca] })
      await assertSucceeds(writeSkill(aluno(env, BETO), { owner: BETO, id, entry, xp, level }))
    },
  )

  test('uma skill por gravação: duas de uma vez ou lastSkill apontando outra falham', async () => {
    const db = aluno(env, ANA)
    const two = { skills: { 'l-sit': skillEntry({ attempts: [] }), manna: skillEntry() }, xp: 70, level: 2, lastSkill: 'l-sit', updatedAt: serverTimestamp() }
    await assertFails(setDoc(progressRef(db), two, { merge: true }))
    await assertFails(writeSkill(db, { id: 'manna', entry: skillEntry(), extra: { lastSkill: 'l-sit' } }))
    // Mais de 150 skills no mapa: falha (o catálogo tem bem menos).
    let big
    await env.withSecurityRulesDisabled(async (ctx) => {
      const skills = Object.fromEntries(Array.from({ length: 150 }, (_, index) => [`s${index}`, skillEntry()]))
      await setDoc(doc(ctx.firestore(), 'users', BETO, 'skills', 'progress'), skillProgressData({ skills, lastSkill: 's0' }))
      big = skills
    })
    expect(Object.keys(big)).toHaveLength(150)
    await assertFails(writeSkill(aluno(env, BETO), { owner: BETO, id: 'mais-uma', entry: skillEntry() }))
  })

  test('o aluno não se valida: não cria, não troca e não apaga validatedBy de skill conquistada', async () => {
    const db = aluno(env, ANA)
    await assertFails(writeSkill(db, { id: 'frog-stand', entry: { validatedBy: { uid: ANA, name: ANA, at: serverTimestamp() } } }))
    await assertFails(writeSkill(db, { id: 'frog-stand', entry: { validatedBy: { uid: JOAO, name: JOAO, at: serverTimestamp() } } }))
    await assertFails(writeSkill(db, { id: 'flexao', entry: { validatedBy: { name: 'Outro' } } }))
    await assertFails(writeSkill(db, { id: 'flexao', entry: { validatedBy: deleteField() } }))
    await assertFails(writeSkill(db, { id: 'manna', entry: conqueredEntry({ validatedBy: { uid: JOAO, name: JOAO, at: serverTimestamp() } }) }))
  })

  test('tentativa nova numa skill validada não mexe na validação; desfazer a conquista leva a validação junto', async () => {
    const db = aluno(env, ANA)
    const attempts = [skillAttempt({ date: YESTERDAY, value: 10, sets: 3 }), skillAttempt({ value: 12, sets: 3 })]
    await assertSucceeds(writeSkill(db, { id: 'flexao', entry: { status: 'conquistada', best: { value: 12, sets: 3, unit: 'reps', date: TODAY }, attempts } }))
    expect((await stored()).skills.flexao.validatedBy.uid).toBe(JOAO)
    // Desfazer sem tirar a validação: validação só existe em skill conquistada.
    await assertFails(writeSkill(db, { id: 'flexao', entry: { status: 'em_progresso', achievedAt: deleteField() } }))
    await assertSucceeds(writeSkill(db, { id: 'flexao', entry: { status: 'em_progresso', achievedAt: deleteField(), validatedBy: deleteField() } }))
    expect((await stored()).skills.flexao.validatedBy).toBeUndefined()
  })

  test('só o documento progress; ninguém apaga; subcoleção negada; a regra genérica não abre skills', async () => {
    const db = aluno(env, ANA)
    await assertFails(setDoc(progressRef(db, ANA, 'outro'), skillProgressData()))
    await assertFails(setDoc(progressRef(db, ANA, 'validations'), { skills: {} }))
    await assertFails(setDoc(doc(db, 'users', ANA, 'skills', 'progress', 'fotos', 'x'), { url: 'x' }))
    await assertFails(setDoc(progressRef(db), { qualquer: 'coisa' }))
    await assertFails(deleteDoc(progressRef(db)))
    await assertFails(deleteDoc(progressRef(personal(env, JOAO))))
  })
})

describe('skills/progress: o personal', () => {
  test('um registro com validação nula recebe a primeira assinatura do personal', async () => {
    const id = 'frog-stand'
    await assertSucceeds(writeSkill(aluno(env, ANA), { id, entry: { validatedBy: null } }))
    await assertSucceeds(validateLikeApp(personal(env, JOAO), { id, value: joaoValidation() }))
    expect((await stored()).skills[id].validatedBy.uid).toBe(JOAO)
  })

  test('duas confirmações pendentes de personais ativos conservam a primeira assinatura', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'coachLinks', `${PAULA}_${ANA}`), newLink(PAULA, ANA, token('convitePaulaAna'))),
    )
    const id = 'frog-stand'
    const primeiro = personal(env, JOAO)
    const segundo = personal(env, PAULA)
    for (const db of [primeiro, segundo]) {
      const snap = await getDocFromServer(progressRef(db))
      expect(snap.data().skills[id]).not.toHaveProperty('validatedBy')
    }
    await assertSucceeds(validateLikeApp(primeiro, { id, value: joaoValidation() }))
    await assertFails(validateLikeApp(segundo, { id, value: { uid: PAULA, name: PAULA, at: serverTimestamp() } }))
    expect((await stored()).skills[id].validatedBy.uid).toBe(JOAO)
  })

  test('com vínculo ativo, lê e valida uma skill conquistada (uid, nome do perfil, hora do servidor)', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(getDoc(progressRef(db)))
    await assertSucceeds(validateLikeApp(db, { id: 'frog-stand', value: joaoValidation() }))
    const after = await stored()
    expect(after.skills['frog-stand'].validatedBy).toMatchObject({ uid: JOAO, name: JOAO })
    expect(after.skills['frog-stand'].attempts).toHaveLength(1)
    expect(after.xp).toBe(70)
  })

  test('sair do acompanhamento depois de abrir o mapa impede a validação pendente no mesmo cliente', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(getDocFromServer(progressRef(db)))
    await assertSucceeds(deleteDoc(doc(aluno(env, ANA), 'coachLinks', `${JOAO}_${ANA}`)))
    await assertFails(validateLikeApp(db, { id: 'frog-stand', value: joaoValidation() }))
    await assertFails(getDocFromServer(progressRef(db)))
    expect((await stored()).skills['frog-stand']).not.toHaveProperty('validatedBy')
  })

  test('validação em nome de outro, com outro nome, hora do aparelho ou campo extra falha', async () => {
    const db = personal(env, JOAO)
    for (const value of [
      joaoValidation({ uid: PAULA }),
      joaoValidation({ name: 'João Victor' }),
      joaoValidation({ at: Timestamp.now() }),
      joaoValidation({ nota: 'boa!' }),
      { uid: JOAO, at: serverTimestamp() },
      true,
    ]) {
      await assertFails(validateLikeApp(db, { id: 'frog-stand', value }))
    }
  })

  test('não valida skill em progresso nem skill que o aluno não tem', async () => {
    const db = personal(env, JOAO)
    await assertFails(validateLikeApp(db, { id: 'l-sit', value: joaoValidation() }))
    await assertFails(validateLikeApp(db, { id: 'manna', value: joaoValidation() }))
  })

  test('não mexe no resto: tentativas, status, melhor marca, data, xp, nível, outra skill', async () => {
    const db = personal(env, JOAO)
    const ref = progressRef(db)
    // Junto com uma validação válida: a única razão para falhar é o campo a mais.
    const touch = (path, value) =>
      updateDoc(ref, new FieldPath('skills', 'frog-stand', 'validatedBy'), joaoValidation(), new FieldPath(...path), value, 'lastSkill', 'frog-stand', 'updatedAt', serverTimestamp())
    await assertFails(touch(['skills', 'frog-stand', 'attempts'], []))
    await assertFails(touch(['skills', 'frog-stand', 'status'], 'em_progresso'))
    await assertFails(touch(['skills', 'frog-stand', 'best'], null))
    await assertFails(touch(['skills', 'frog-stand', 'achievedAt'], TODAY))
    await assertFails(touch(['xp'], 9999))
    await assertFails(touch(['level'], 50))
    await assertFails(touch(['skills', 'l-sit', 'status'], 'conquistada'))
    // Validar uma e apontar outra no lastSkill; validar duas de uma vez.
    await assertFails(validateLikeApp(db, { id: 'frog-stand', value: joaoValidation(), lastSkill: 'l-sit' }))
    await assertFails(
      updateDoc(ref, new FieldPath('skills', 'frog-stand', 'validatedBy'), joaoValidation(), new FieldPath('skills', 'paralela', 'validatedBy'), joaoValidation(), 'lastSkill', 'frog-stand', 'updatedAt', serverTimestamp()),
    )
    // Nem o documento inteiro por cima.
    await assertFails(setDoc(ref, skillProgressData({ skills: { 'frog-stand': conqueredEntry({ validatedBy: joaoValidation() }) }, lastSkill: 'frog-stand' })))
  })

  test('desfaz a própria validação; não desfaz a de outro personal', async () => {
    const db = personal(env, JOAO)
    await assertSucceeds(validateLikeApp(db, { id: 'flexao', value: deleteField() }))
    expect((await stored()).skills.flexao.validatedBy).toBeUndefined()
    await assertFails(validateLikeApp(db, { id: 'paralela', value: deleteField() }))
  })

  test('personal sem vínculo, pausado ou sem a claim, outro aluno e anônimo não leem nem validam', async () => {
    const anon = env.unauthenticatedContext().firestore()
    for (const db of [personal(env, PAULA), aluno(env, BETO), anon]) {
      await assertFails(getDoc(progressRef(db)))
      await assertFails(validateLikeApp(db, { id: 'frog-stand', value: { uid: PAULA, name: PAULA, at: serverTimestamp() } }))
    }
    // Vínculo ativo vale só com a claim de personal.
    await assertFails(validateLikeApp(aluno(env, JOAO), { id: 'frog-stand', value: joaoValidation() }))
    await assertFails(writeSkill(aluno(env, BETO), { id: 'invasao', entry: skillEntry() }))
    await pauseJoaoAndAna()
    await assertFails(getDoc(progressRef(personal(env, JOAO))))
    await assertFails(validateLikeApp(personal(env, JOAO), { id: 'frog-stand', value: joaoValidation() }))
  })
})
