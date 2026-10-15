import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore'

export const PROJECT_ID = 'demo-jotafit'

// Personagens fixos dos testes
export const ANA = 'ana' // aluna
export const BETO = 'beto' // aluno
export const JOAO = 'joao' // personal com vínculo ativo com a Ana
export const PAULA = 'paula' // personal sem vínculo nenhum, com convites

// Tokens de convite (32 caracteres base64url, como os do app)
export function token(label) {
  return label.padEnd(32, '0')
}
export const OPEN = token('paulaOpen') // Paula, aberto, válido
export const EXPIRED = token('paulaExpired') // Paula, aberto, mas vencido
export const REVOKED = token('paulaRevoked') // Paula, revogado
export const USED = token('paulaUsed') // Paula, já usado por outra pessoa
export const JOAO_OPEN = token('joaoOpen') // João, aberto, válido

const DAY = 24 * 60 * 60 * 1000

export async function createEnv() {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(import.meta.dirname, '../../firestore.rules'), 'utf8'),
    },
  })
}

const past = Timestamp.fromDate(new Date('2026-10-01T10:00:00Z'))

export function profile(uid, overrides = {}) {
  return {
    name: uid,
    email: `${uid}@exemplo.com`,
    photoURL: null,
    role: 'aluno',
    createdAt: past,
    updatedAt: past,
    ...overrides,
  }
}

export function newProfile(uid, overrides = {}) {
  return {
    ...profile(uid),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

function storedInvite(personalUid, overrides = {}) {
  return {
    personalUid,
    personalName: personalUid,
    note: null,
    status: 'open',
    createdAt: Timestamp.now(),
    expiresAt: Timestamp.fromMillis(Date.now() + 6 * DAY),
    usedBy: null,
    ...overrides,
  }
}

// Convite novo, como o app cria (createdAt do servidor, validade de 7 dias menos uma folga).
export function newInvite(personalUid, overrides = {}) {
  return {
    personalUid,
    personalName: personalUid,
    note: null,
    status: 'open',
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * DAY - 60 * 60 * 1000),
    usedBy: null,
    ...overrides,
  }
}

// Vínculo como o aluno cria ao aceitar.
export function newLink(personalUid, alunoId, inviteToken, overrides = {}) {
  return {
    personalUid,
    alunoId,
    status: 'active',
    inviteToken,
    personalName: personalUid,
    alunoName: alunoId,
    alunoPhotoURL: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// Programa como o app grava: dias e itens dentro do documento, snapshot do exercício no item.
export function programData(createdBy, overrides = {}) {
  return {
    name: 'Força A',
    goal: null,
    active: true,
    createdBy,
    createdByName: createdBy,
    days: [
      {
        id: 'd1',
        name: 'Treino A',
        focus: 'Peito e tríceps',
        items: [
          {
            id: 'i1',
            exerciseId: 'barbell-bench-press',
            ex: {
              name: 'Supino reto com barra',
              group: 'Peito',
              primary: ['chest'],
              secondary: ['triceps', 'front-deltoids'],
              view: 'anterior',
              focus: 'upper',
              equipment: 'Barra',
              tracking: 'weight_reps',
            },
            sets: 4,
            repMin: 8,
            repMax: 10,
            loadKg: 40,
            restSec: 90,
          },
        ],
      },
    ],
    videoUrls: [],
    createdAt: past,
    updatedAt: past,
    ...overrides,
  }
}

export function newProgram(createdBy, overrides = {}) {
  return programData(createdBy, { createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...overrides })
}

// Exercício próprio: mesma forma do item do catálogo + custom.
export function exerciseData(overrides = {}) {
  return {
    name: 'Remada no aparelho da academia',
    nameEn: null,
    aliases: [],
    group: 'Costas',
    primary: ['upper-back'],
    secondary: ['biceps'],
    view: 'posterior',
    focus: 'upper',
    equipment: 'Máquina',
    place: 'academia',
    tracking: 'weight_reps',
    steps: ['Peito no apoio, puxe até a linha do umbigo.'],
    custom: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// ---------- treino registrado (fase 3) ----------

const startedAt = Timestamp.fromDate(new Date('2026-10-15T10:00:00Z'))

const benchEx = {
  name: 'Supino reto com barra',
  group: 'Peito',
  primary: ['chest'],
  secondary: ['triceps', 'front-deltoids'],
  view: 'anterior',
  focus: 'upper',
  equipment: 'Barra',
  tracking: 'weight_reps',
}

export function sessionExercise(overrides = {}) {
  return {
    itemId: 'i1',
    exerciseId: 'barbell-bench-press',
    ex: benchEx,
    target: { sets: 3, repMin: 8, repMax: 10, loadKg: 40, restSec: 90 },
    sets: [
      { type: 'warmup', weightKg: 20, reps: 12, done: true, doneAt: 1760522400000 },
      { type: 'work', weightKg: 40, reps: 10, done: true, doneAt: 1760522520000 },
      { type: 'work', weightKg: 40, reps: 9, done: false },
    ],
    ...overrides,
  }
}

// Sessão como o app grava: um documento só, exercícios e séries dentro.
export function sessionData(overrides = {}) {
  return {
    programId: 'p1',
    programName: 'Força A',
    dayId: 'd1',
    dayName: 'Treino A',
    status: 'active',
    startedAt,
    date: '2026-10-15',
    retro: false,
    exercises: [sessionExercise()],
    totals: { volumeKg: 400, sets: 1, reps: 10, durationSec: 0 },
    prs: [],
    muscles: [],
    createdAt: past,
    updatedAt: past,
    ...overrides,
  }
}

export function newSession(overrides = {}) {
  return sessionData({ createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...overrides })
}

// Conclusão como o app grava (status, fim, totais, recordes e músculos).
export function finishPatch(overrides = {}) {
  return {
    status: 'done',
    finishedAt: Timestamp.fromDate(new Date('2026-10-15T11:00:00Z')),
    durationSec: 3600,
    totals: { volumeKg: 760, sets: 2, reps: 19, durationSec: 0 },
    prs: [{ exerciseId: 'barbell-bench-press', kind: 'weight', value: 40 }],
    muscles: ['chest'],
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

export function exerciseStatsData(overrides = {}) {
  const sets = [{ type: 'work', weightKg: 40, reps: 10 }]
  return {
    name: 'Supino reto com barra',
    last: { sessionId: 's0', date: '2026-10-08', sets },
    best: { weightKg: 40, reps: 10, volumeKg: 400, e1rm: 53.33, dates: { weightKg: '2026-10-08' } },
    history: [{ sessionId: 's0', date: '2026-10-08', topWeightKg: 40, topReps: 10, volumeKg: 400, e1rm: 53.33, sets }],
    count: 1,
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

export function trainingStatsData(overrides = {}) {
  const lastSession = { id: 's0', dayId: 'd1', dayName: 'Treino A', date: '2026-10-08', programId: 'p1' }
  return {
    lastSession,
    streakWeeks: 1,
    weekKey: '2026-W42',
    weekSessions: 0,
    weekVolumeKg: 0,
    weekSets: 0,
    calendar: { '2026-10': ['08'] },
    totalSessions: 1,
    recent: [{ ...lastSession, durationSec: 3500, volumeKg: 400, prs: 0 }],
    lastByDay: { d1: { id: 's0', date: '2026-10-08', volumeKg: 400, durationSec: 3500, sets: 1, reps: 10 } },
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// ---------- relatórios (fase 5) ----------

// Um período (semana ISO, mês ou tudo): contadores e séries por músculo (principal 1, secundário 0,5) e só
// as diretas (do músculo principal).
export function bucketData(overrides = {}) {
  return { sessions: 1, volumeKg: 400, sets: 1, durationSec: 3500, timed: 1, prs: 0, muscles: { chest: 1, triceps: 0.5 }, direct: { chest: 1 }, ...overrides }
}

// stats/reports: o que os relatórios do treino leem, gravado no mesmo batch que stats/training.
export function reportsStatsData(overrides = {}) {
  return {
    weeks: { '2026-W41': bucketData() },
    months: { '2026-10': bucketData() },
    total: bucketData(),
    days: { '2026-10-08': [{ id: 's0', name: 'Treino A' }] },
    records: [],
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// stats/nutrition: um resumo por dia com comida (kcal, proteína, meta do dia e se ficou na faixa de ±10%).
export function nutritionEntry(overrides = {}) {
  return { kcal: 2300, proteinG: 140, goalKcal: 2400, inTarget: true, ...overrides }
}

export function nutritionStatsData(overrides = {}) {
  return { days: { '2026-10-14': nutritionEntry() }, updatedAt: serverTimestamp(), ...overrides }
}

// Ana: stats/reports e stats/nutrition já gravados (o painel do personal e os relatórios leem).
export async function seedReports(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'users', ANA, 'stats', 'reports'), reportsStatsData({ updatedAt: past }))
    await setDoc(doc(db, 'users', ANA, 'stats', 'nutrition'), nutritionStatsData({ updatedAt: past }))
  })
}

// Ana: sessão concluída s0 (8/out), sessão ativa s1 (hoje), exerciseStats do supino e stats/training.
export async function seedTraining(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    const doneAt = Timestamp.fromDate(new Date('2026-10-08T11:00:00Z'))
    await setDoc(
      doc(db, 'users', ANA, 'sessions', 's0'),
      sessionData({ status: 'done', date: '2026-10-08', finishedAt: doneAt, durationSec: 3500, muscles: ['chest'] }),
    )
    await setDoc(doc(db, 'users', ANA, 'sessions', 's1'), sessionData())
    await setDoc(doc(db, 'users', ANA, 'exerciseStats', 'barbell-bench-press'), exerciseStatsData({ updatedAt: past }))
    await setDoc(doc(db, 'users', ANA, 'stats', 'training'), trainingStatsData({ updatedAt: past }))
  })
}

// Ana e Beto com perfil; João com vínculo ativo com a Ana; Paula com convites em vários estados.
// Programas: p1 da Ana montado pelo João (ativo); `antigo` da Ana montado pela Paula, com quem ela
// não tem vínculo; b1 do Beto montado por ele mesmo. Ana tem um exercício próprio (e1).
export async function seed(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'users', ANA), profile(ANA))
    await setDoc(doc(db, 'users', BETO), profile(BETO))
    await setDoc(doc(db, 'users', JOAO), profile(JOAO, { role: 'personal' }))
    await setDoc(doc(db, 'users', PAULA), profile(PAULA, { role: 'personal' }))
    await setDoc(doc(db, 'users', ANA, 'foodLogs', 'f1'), { kcal: 520 })
    await setDoc(doc(db, 'users', ANA, 'programs', 'p1'), programData(JOAO))
    await setDoc(doc(db, 'users', ANA, 'programs', 'antigo'), programData(PAULA, { name: 'Programa antigo' }))
    await setDoc(doc(db, 'users', BETO, 'programs', 'b1'), programData(BETO, { name: 'Meu treino' }))
    await setDoc(doc(db, 'users', ANA, 'exercises', 'e1'), exerciseData({ createdAt: past, updatedAt: past }))
    await setDoc(doc(db, 'users', BETO, 'foodLogs', 'f1'), { kcal: 300 })
    await setDoc(doc(db, 'coachLinks', `${JOAO}_${ANA}`), {
      personalUid: JOAO,
      alunoId: ANA,
      status: 'active',
      inviteToken: token('joaoAntigo'),
      personalName: JOAO,
      alunoName: ANA,
      alunoPhotoURL: null,
      createdAt: past,
      updatedAt: past,
    })
    await setDoc(doc(db, 'invites', OPEN), storedInvite(PAULA, { note: 'Beto' }))
    await setDoc(
      doc(db, 'invites', EXPIRED),
      storedInvite(PAULA, { createdAt: past, expiresAt: Timestamp.fromMillis(Date.now() - DAY) }),
    )
    await setDoc(doc(db, 'invites', REVOKED), storedInvite(PAULA, { status: 'revoked' }))
    await setDoc(doc(db, 'invites', USED), storedInvite(PAULA, { status: 'used', usedBy: 'carla' }))
    await setDoc(doc(db, 'invites', JOAO_OPEN), storedInvite(JOAO))
  })
}

export function aluno(env, uid) {
  return env.authenticatedContext(uid, { email: `${uid}@exemplo.com` }).firestore()
}

export function personal(env, uid) {
  return env.authenticatedContext(uid, { email: `${uid}@exemplo.com`, role: 'personal' }).firestore()
}

// ---------- alimentação, peso e metas (fase 4) ----------

export const TODAY = '2026-10-15'
export const YESTERDAY = '2026-10-14'

// Item do dia como o app grava: snapshot do alimento (base por porção) e a quantidade lançada.
export function foodItem(overrides = {}) {
  return {
    id: 'it1',
    slot: 'cafe',
    foodId: 'seed_ovo_inteiro',
    name: 'Ovo de galinha inteiro',
    brand: null,
    qty: { servings: 2, grams: 100 },
    per: { label: '1 unidade', grams: 50, kcal: 74, proteinG: 6.3, carbsG: 0.6, fatG: 5, fiberG: 0 },
    kcal: 148,
    proteinG: 12.6,
    carbsG: 1.2,
    fatG: 10,
    fiberG: 0,
    source: 'catalogo',
    createdAt: 1760522400000,
    ...overrides,
  }
}

export function goalSnapshot(overrides = {}) {
  return { kcal: 2400, proteinG: 150, carbsG: 280, fatG: 70, fiberG: 30, waterMl: 2500, ...overrides }
}

export function foodDayData(date, overrides = {}) {
  return {
    date,
    items: [foodItem()],
    waterMl: 500,
    totals: { kcal: 148, proteinG: 12.6, carbsG: 1.2, fatG: 10, fiberG: 0 },
    goalSnapshot: goalSnapshot(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// Alimento próprio (ou vindo do Open Food Facts, com barcode).
export function foodData(overrides = {}) {
  return {
    name: 'Pão de queijo da padaria',
    brand: null,
    servingLabel: '1 unidade',
    servingGrams: 40,
    kcal: 130,
    proteinG: 3,
    carbsG: 14,
    fatG: 7,
    fiberG: 0.3,
    barcode: null,
    favorite: false,
    source: 'proprio',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// Refeição salva: nome, refeição padrão e os itens (mesma forma dos itens do dia).
export function mealData(overrides = {}) {
  return {
    name: 'Café padrão',
    slot: 'cafe',
    items: [foodItem()],
    totals: { kcal: 148, proteinG: 12.6, carbsG: 1.2, fatG: 10, fiberG: 0 },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

export function weightData(date, overrides = {}) {
  return { date, weightKg: 82.4, note: null, updatedAt: serverTimestamp(), ...overrides }
}

export function bodyStatsData(overrides = {}) {
  const last = { date: TODAY, weightKg: 82.4 }
  return {
    last,
    first: { date: '2026-09-01', weightKg: 85 },
    recent: [{ date: '2026-09-01', weightKg: 85 }, last],
    trendKg: 82.4,
    weeklyRateKg: -0.4,
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// Meta como o app grava: quem definiu é quem está logado (nome igual ao do perfil).
export function nutritionProfileData(setBy, overrides = {}) {
  return {
    sex: 'feminino',
    birthYear: 1995,
    heightCm: 165,
    activity: 'moderado',
    goal: 'perder',
    targetKcal: 1800,
    targetProteinG: 130,
    targetCarbsG: 180,
    targetFatG: 55,
    targetFiberG: 25,
    targetWaterMl: 2500,
    targetWeightKg: 60,
    setBy,
    setByName: setBy,
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// ---------- ficha do aluno (fase 1.5) ----------

// Ficha como o app grava ao fim da conversa: todas as chaves, opcionais em null ou lista vazia.
export function intakeData(overrides = {}) {
  return {
    goal: 'ganhar_massa',
    experience: 'intermediario',
    daysPerWeek: 4,
    sessionMin: 60,
    setup: ['academia', 'barra_paralelas'],
    limitations: ['joelho'],
    limitationsNote: 'Dor no joelho direito ao agachar fundo.',
    sex: 'feminino',
    birthYear: 1995,
    heightCm: 165,
    weightKg: 62.5,
    targetWeightKg: 60,
    food: ['sem_lactose'],
    foodNote: null,
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// Ana já respondeu a ficha (o João lê; o Beto não tem).
export async function seedIntake(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users', ANA, 'intake', 'main'), intakeData({ updatedAt: past }))
  })
}

// ---------- suplementos e remédios (fase 10) ----------

// Item como o app grava: tipo, nome, dose em texto, momento do dia, frequência, ativo e a ordem da lista.
export function supplementData(overrides = {}) {
  return {
    kind: 'suplemento',
    name: 'Creatina',
    dose: '5 g',
    moment: 'manha',
    schedule: { type: 'diario' },
    note: null,
    active: true,
    order: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  }
}

// Marcações de um dia: item -> quando marcou (ms). Um documento por dia.
export function supplementDayData(date, overrides = {}) {
  return { date, taken: { s1: { at: 1760522400000 } }, updatedAt: serverTimestamp(), ...overrides }
}

// stats/supplements: os dias tomados de cada item por mês (12 meses), o que o histórico e o personal leem.
export function supplementStatsData(overrides = {}) {
  return { items: { s1: { monthDays: { '2026-10': ['14'] } } }, updatedAt: serverTimestamp(), ...overrides }
}

// Ana: creatina (s1) e um remédio só em alguns dias (s2); marcou a creatina ontem; o resumo sabe disso.
export async function seedSupplements(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'users', ANA, 'supplements', 's1'), supplementData({ createdAt: past, updatedAt: past }))
    await setDoc(
      doc(db, 'users', ANA, 'supplements', 's2'),
      supplementData({ kind: 'medicamento', name: 'Remédio da pressão', dose: '', moment: 'noite', schedule: { type: 'dias', days: [0, 2, 4] }, order: 1, createdAt: past, updatedAt: past }),
    )
    await setDoc(doc(db, 'users', ANA, 'supplementDays', YESTERDAY), supplementDayData(YESTERDAY, { updatedAt: past }))
    await setDoc(doc(db, 'users', ANA, 'stats', 'supplements'), supplementStatsData({ updatedAt: past }))
  })
}

// ---------- árvore de skills (fase 11) ----------

// Uma tentativa como o app grava: data, valor por série (segundos ou repetições) e séries.
export function skillAttempt(overrides = {}) {
  return { date: TODAY, value: 8, sets: 3, ...overrides }
}

// A skill no mapa do aluno: em progresso, com a melhor tentativa e o histórico curto.
export function skillEntry(overrides = {}) {
  return { status: 'em_progresso', best: { value: 8, sets: 3, unit: 's', date: TODAY }, attempts: [skillAttempt()], ...overrides }
}

// Conquistada ontem (critério batido: 3 × 10 s).
export function conqueredEntry(overrides = {}) {
  return skillEntry({
    status: 'conquistada',
    achievedAt: YESTERDAY,
    best: { value: 10, sets: 3, unit: 's', date: YESTERDAY },
    attempts: [skillAttempt({ date: YESTERDAY, value: 10 })],
    ...overrides,
  })
}

// users/{uid}/skills/progress: o mapa inteiro num documento só, com o resumo (xp, nível) e a skill que a última
// gravação mudou (lastSkill).
export function skillProgressData(overrides = {}) {
  return { skills: { 'l-sit': skillEntry() }, xp: 0, level: 1, lastSkill: 'l-sit', updatedAt: serverTimestamp(), ...overrides }
}

// Ana: frog stand conquistado ontem (aguardando o João), L-sit em progresso, flexão validada pelo João e
// paralela validada pela Paula (que não acompanha mais a Ana).
export async function seedSkills(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const reps = { value: 10, sets: 3, unit: 'reps', date: YESTERDAY }
    await setDoc(
      doc(ctx.firestore(), 'users', ANA, 'skills', 'progress'),
      skillProgressData({
        skills: {
          'frog-stand': conqueredEntry(),
          'l-sit': skillEntry(),
          flexao: conqueredEntry({ best: reps, validatedBy: { uid: JOAO, name: JOAO, at: past } }),
          paralela: conqueredEntry({ best: reps, validatedBy: { uid: PAULA, name: PAULA, at: past } }),
        },
        xp: 70,
        level: 2,
        lastSkill: 'frog-stand',
        updatedAt: past,
      }),
    )
  })
}

// Ana: dia de ontem com 1 item, alimento próprio, refeição salva, peso, stats/body e meta do João.
export async function seedFood(env) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'users', ANA, 'foodDays', YESTERDAY), foodDayData(YESTERDAY, { updatedAt: past }))
    await setDoc(doc(db, 'users', ANA, 'foods', 'f1'), foodData({ createdAt: past, updatedAt: past }))
    await setDoc(doc(db, 'users', ANA, 'meals', 'm1'), mealData({ createdAt: past, updatedAt: past }))
    await setDoc(doc(db, 'users', ANA, 'weights', TODAY), weightData(TODAY, { updatedAt: past }))
    await setDoc(doc(db, 'users', ANA, 'stats', 'body'), bodyStatsData({ updatedAt: past }))
    await setDoc(doc(db, 'users', ANA, 'nutrition', 'profile'), nutritionProfileData(JOAO, { updatedAt: past }))
  })
}
