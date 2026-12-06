#!/usr/bin/env node
// Migração dos dados do João da Praxis para o Jota Fit (fase 6). A conta é feita por
// src/lib/migration/praxis.js com as funções do próprio app; aqui só a leitura e a gravação no Firestore.
//
// Uso: node scripts/migrate-praxis.mjs --input <export.json> (--uid <uid> | --email <email>)
//        [--dry-run | --apply | --undo] [--emulator] [--project <id>] [--include-smoke] [--replace-profile]
//        [--only regime]
//
//   --dry-run (padrão)  lê o destino, calcula e imprime o relatório. Não grava nada.
//   --apply             grava (lotes de até 400). Idempotente: ids praxis_<id da Praxis>.
//   --undo              apaga só os documentos praxis_* (e os itens e marcações praxis_* dos dias) e refaz os resumos.
//   --emulator          FIRESTORE_EMULATOR_HOST (padrão 127.0.0.1:8080), projeto demo-jotafit.
//   --include-smoke     migra também a sessão de teste "smoke" da A.N.A. (fica de fora por padrão).
//   --replace-profile   troca a meta que já existe no app pela da Praxis (por padrão a do app fica).
//   --only regime       só suplementos, remédios e marcações (supplements, supplementDays, stats/supplements),
//                       com --dry-run, --apply ou --undo. Para quem já migrou o resto: regravar programa,
//                       sessões e comida desfaria o que foi editado no app desde a primeira rodada.
//
// Credencial (fora do emulador): FIREBASE_SERVICE_ACCOUNT_B64 ou GOOGLE_APPLICATION_CREDENTIALS, como
// scripts/set-role.mjs. Sem credencial, o dry-run calcula só pelo export (sem conferir o destino).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cert, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { CURATED } from '../src/lib/catalog/aliases.js'
import { planMigration, planUndo, regimeOnly } from '../src/lib/migration/praxis.js'
import { formatDayMonth } from '../src/lib/training/dates.js'
import { nextDay } from '../src/lib/training/today.js'

const BATCH_LIMIT = 400
const ROOT = resolve(import.meta.dirname, '..')

function fail(message, code = 1) {
  console.error(`Erro: ${message}`)
  process.exit(code)
}

function parseArgs(argv) {
  const args = { mode: 'dry-run', emulator: false, includeSmoke: false, replaceProfile: false }
  const modes = { '--dry-run': 'dry-run', '--apply': 'apply', '--undo': 'undo' }
  const chosen = []
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (modes[arg]) chosen.push(modes[arg])
    else if (arg === '--emulator') args.emulator = true
    else if (arg === '--include-smoke') args.includeSmoke = true
    else if (arg === '--replace-profile') args.replaceProfile = true
    else if (['--input', '--uid', '--email', '--project', '--only'].includes(arg)) {
      const value = argv[i + 1]
      if (!value || value.startsWith('--')) fail(`${arg} precisa de um valor.`)
      args[arg.slice(2)] = value
      i += 1
    } else fail(`argumento desconhecido: ${arg}`)
  }
  if (chosen.length > 1) fail('escolha um só: --dry-run, --apply ou --undo.')
  if (args.only && args.only !== 'regime') fail('--only aceita só "regime".')
  if (chosen.length) args.mode = chosen[0]
  if (!args.input && args.mode !== 'undo') fail('uso: node scripts/migrate-praxis.mjs --input <export.json> (--uid <uid> | --email <email>) [--dry-run | --apply | --undo] [--emulator] [--only regime]')
  if (!args.uid && !args.email) fail('diga de quem são os dados: --uid <uid> ou --email <email>.')
  return args
}

function credential() {
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_B64
  if (b64) {
    try {
      return JSON.parse(Buffer.from(b64, 'base64').toString('utf8'))
    } catch {
      fail('FIREBASE_SERVICE_ACCOUNT_B64 não é um JSON válido em base64.')
    }
  }
  const path = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (path) {
    try {
      return JSON.parse(readFileSync(path, 'utf8'))
    } catch {
      fail(`Não consegui ler a credencial em ${path}.`)
    }
  }
  return null
}

// Emulador, produção (com credencial) ou nenhum (dry-run só pelo export).
function connect(args) {
  if (args.emulator) {
    process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080'
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099'
    const projectId = args.project ?? process.env.GCLOUD_PROJECT ?? 'demo-jotafit'
    const app = initializeApp({ projectId })
    return { app, label: `emulador ${process.env.FIRESTORE_EMULATOR_HOST} · projeto ${projectId}` }
  }
  if (process.env.FIRESTORE_EMULATOR_HOST) fail('FIRESTORE_EMULATOR_HOST está definido: use --emulator (ou tire a variável para falar com a produção).')
  const account = credential()
  if (!account) {
    if (args.mode !== 'dry-run') fail('Defina FIREBASE_SERVICE_ACCOUNT_B64 ou GOOGLE_APPLICATION_CREDENTIALS (ou use --emulator).')
    return { app: null, label: 'sem conexão (só o export; o destino não foi conferido)' }
  }
  const projectId = args.project ?? account.project_id
  const app = initializeApp({ credential: cert(account), projectId })
  return { app, label: `PRODUÇÃO · projeto ${projectId}` }
}

const readJson = (path) => JSON.parse(readFileSync(resolve(path), 'utf8'))
const toMs = (value) => (value?.toMillis ? value.toMillis() : (value ?? null))

// Tudo o que a conta precisa do destino, e a versão (updateTime) de cada documento que pode ser regravado.
async function readExisting(db, uid) {
  const user = db.doc(`users/${uid}`)
  const all = (name) => user.collection(name).get()
  const ids = (name) => user.collection(name).select().get()
  const [profileDoc, programs, sessions, exercises, foods, meals, days, weights, exerciseStats, training, body, nutrition, reports, nutritionStats, supplements, supplementDays, supplementStats] = await Promise.all([
    user.get(),
    all('programs'),
    all('sessions'),
    ids('exercises'),
    ids('foods'),
    ids('meals'),
    all('foodDays'),
    all('weights'),
    ids('exerciseStats'),
    user.collection('stats').doc('training').get(),
    user.collection('stats').doc('body').get(),
    user.collection('nutrition').doc('profile').get(),
    user.collection('stats').doc('reports').get(),
    user.collection('stats').doc('nutrition').get(),
    ids('supplements'),
    all('supplementDays'),
    user.collection('stats').doc('supplements').get(),
  ])
  const versions = new Map()
  const track = (path, snap) => snap.exists && versions.set(path, snap.updateTime)
  for (const snap of days.docs) track(`foodDays/${snap.id}`, snap)
  for (const snap of weights.docs) track(`weights/${snap.id}`, snap)
  for (const snap of exerciseStats.docs) track(`exerciseStats/${snap.id}`, snap)
  for (const snap of supplementDays.docs) track(`supplementDays/${snap.id}`, snap)
  track('stats/training', training)
  track('stats/body', body)
  track('nutrition/profile', nutrition)
  track('stats/reports', reports)
  track('stats/nutrition', nutritionStats)
  track('stats/supplements', supplementStats)
  const existing = {
    sessions: sessions.docs.map((snap) => {
      const data = snap.data()
      return { ...data, id: snap.id, startedAt: toMs(data.startedAt), finishedAt: toMs(data.finishedAt) }
    }),
    days: Object.fromEntries(days.docs.map((snap) => [snap.id, snap.data()])),
    weights: weights.docs.map((snap) => ({ date: snap.data().date, weightKg: snap.data().weightKg, note: snap.data().note ?? null })),
    profile: nutrition.exists ? nutrition.data() : null,
    ids: Object.fromEntries([
      ['programs', programs.docs.map((snap) => snap.id)],
      ['sessions', sessions.docs.map((snap) => snap.id)],
      ['exercises', exercises.docs.map((snap) => snap.id)],
      ['foods', foods.docs.map((snap) => snap.id)],
      ['meals', meals.docs.map((snap) => snap.id)],
      ['supplements', supplements.docs.map((snap) => snap.id)],
    ]),
    exerciseStatsIds: exerciseStats.docs.map((snap) => snap.id),
    activeProgramId: profileDoc.exists ? profileDoc.data().activeProgramId ?? null : null,
    programs: programs.docs.map((snap) => ({ id: snap.id, name: snap.data().name, days: snap.data().dayCount ?? (snap.data().days ?? []).length })),
    hasTrainingStats: training.exists,
    hasReportsStats: reports.exists,
    hasNutritionStats: nutritionStats.exists,
    supplementDays: Object.fromEntries(supplementDays.docs.map((snap) => [snap.id, snap.data()])),
    hasSupplementStats: supplementStats.exists,
  }
  return { existing, versions, user: profileDoc.exists ? profileDoc.data() : null }
}

// Grava em lotes. Documento do app ('guarded'): só se não mudou desde a leitura (o app pode estar gravando
// ao mesmo tempo); se mudou, o lote inteiro falha e nada dele fica gravado.
async function commit(db, uid, writes, versions) {
  let batch = db.batch()
  let size = 0
  let batches = 0
  const flush = async () => {
    if (!size) return
    await batch.commit()
    batches += 1
    batch = db.batch()
    size = 0
  }
  for (const write of writes) {
    const ref = db.doc(`users/${uid}/${write.path}`)
    const data = write.data && { ...write.data, updatedAt: FieldValue.serverTimestamp() }
    const version = versions.get(write.path)
    if (write.mode === 'set') batch.set(ref, data)
    else if (write.mode === 'delete') batch.delete(ref)
    else if (!data) {
      if (!version) continue
      batch.delete(ref, { lastUpdateTime: version })
    } else if (version) batch.update(ref, data, { lastUpdateTime: version })
    else batch.create(ref, data)
    size += 1
    if (size >= BATCH_LIMIT) await flush()
  }
  await flush()
  return batches
}

// ---------- relatório ----------

const n = (value) => new Intl.NumberFormat('pt-BR').format(value ?? 0)
const row = (label, from, to, note = '') => `  ${label.padEnd(30)}${String(from ?? '').padStart(5)} → ${String(to ?? '').padEnd(6)}${note}`.trimEnd()
const plural = (count, one, many) => `${n(count)} ${count === 1 ? one : many}`

function trainingLines(report, writes) {
  const { program, sessions } = report
  const reasons = Object.entries(sessions.skippedByReason).map(([reason, count]) => {
    if (reason === 'em andamento') {
      const open = sessions.skipped.filter((item) => item.reason === reason)
      return `${n(count)} em andamento (${open.map((item) => `${formatDayMonth(item.date)}, ${plural(item.sets, 'série', 'séries')}`).join('; ')})`
    }
    return `${n(count)} ${reason}${count > 1 && reason === 'abandonada' ? 's' : ''}`
  })
  const skippedSets = sessions.skipped.reduce((sum, item) => sum + item.sets, 0)
  const programWrite = writes.find((item) => item.path.startsWith('programs/'))
  const stats = writes.find((item) => item.path === 'stats/training')?.data
  const next = programWrite && stats ? nextDay({ id: programWrite.path.split('/')[1], ...programWrite.data }, stats.lastSession) : null
  const timing = sessions.timing
  const lines = [
    'Treino',
    row('programa ativo', program.source, programWrite ? 1 : 0, program.name ?? ''),
    row('dias', program.sourceDays, program.days),
    row('exercícios do programa', program.sourceItems, program.items, `${plural(program.clippedNotes, 'observação cortada', 'observações cortadas')} em 140 caracteres`),
    row('sessões', sessions.source, sessions.migrated, `${n(sessions.program)} do programa + ${plural(sessions.free, 'treino livre', 'treinos livres')}`),
    `      fora: ${reasons.join(' · ') || 'nenhuma'}`,
    row('exercícios das sessões', sessions.sourceExercises, sessions.exercises, `${n(sessions.skippedExercises)} sem série entram como pulados`),
    row('séries', sessions.sourceSets, sessions.sets, `${n(skippedSets)} estão nas sessões que ficaram fora`),
    `      ${n(sessions.failure)} com RIR 0 viram "Até a falha"; ${n(sessions.bands)} com elástico (band_level) vão com o elástico; ${n(sessions.prs)} recordes recalculados em ordem cronológica`,
    `      duração: ${n(timing.normal ?? 0)} normais, ${n(timing.aberta ?? 0)} abertas depois do treino (até a última série), ${n(timing.lancada ?? 0)} lançadas de uma vez (registradas depois, sem duração)`,
    `      resumos: ${plural(report.exerciseStats, 'exerciseStats', 'exerciseStats')} + stats/training e stats/reports · último treino ${sessions.last ? `${sessions.last.dayName} em ${formatDayMonth(sessions.last.date)}` : '—'}${next ? ` · Hoje: ${next.name}` : ''}`,
    `      fora do catálogo (viram exercício próprio): ${report.ownExercises.length ? report.ownExercises.map((item) => item.name).join('; ') : 'nenhum'}`,
  ]
  if (sessions.appSessions) lines.push(`      ${plural(sessions.appSessions, 'sessão do app entra', 'sessões do app entram')} nos resumos junto com as da Praxis`)
  return lines
}

function foodLines(report) {
  const { foods, meals, logs, profile, weights } = report
  const profileNote = { novo: 'nova (sem meta de água: a Praxis não tinha)', substituído: 'substitui a do app', igual: 'igual à do app', 'mantido o do app': 'o app já tem meta: mantida (--replace-profile troca)', inválido: `inválida: ${profile.problem}` }
  return [
    'Alimentação',
    row('alimentos', foods.source, foods.own, `foods/praxis_* (${n(foods.withBarcode)} com código de barras) + ${n(foods.linked)} do catálogo BR que o app já tem igual`),
    row('refeições salvas', meals.source, meals.migrated, meals.skipped.length ? `${plural(meals.skipped.length, 'arquivada', 'arquivadas')} na Praxis fica${meals.skipped.length > 1 ? 'm' : ''} fora` : ''),
    row('registros de comida', logs.source, logs.items, `itens em ${plural(logs.days, 'dia', 'dias')}${logs.servingsFromGrams ? ` (${n(logs.servingsFromGrams)} com a porção refeita pelo peso)` : ''}${logs.invalidDate ? ` · ${n(logs.invalidDate)} com data inválida ficam fora` : ''}${logs.daysMerged ? ` · ${n(logs.daysMerged)} dias já tinham itens do app` : ''}`),
    row('meta (nutrition/profile)', profile.status === 'sem perfil na Praxis' ? 0 : 1, ['novo', 'substituído'].includes(profile.status) ? 1 : 0, profileNote[profile.status] ?? profile.status),
    row('peso', weights.source, weights.migrated, `${weights.kept ? `${n(weights.kept)} já existia no app (mantido) · ` : ''}stats/body refeito`),
    row('aderência da dieta', '', report.nutritionDays, 'dias em stats/nutrition (últimos 120), refeito'),
    row('água', report.water, report.water),
  ]
}

function supplementLines(report) {
  const { supplements, marks } = report
  const skipped = supplements.skipped.map((item) => `${item.name} (${item.reason})`)
  const outMarks = [
    marks.notTaken ? `${n(marks.notTaken)} "não tomou"` : null,
    marks.missingItem ? `${plural(marks.missingItem, 'de item que ficou de fora', 'de itens que ficaram de fora')}` : null,
    marks.invalidDate ? `${n(marks.invalidDate)} com data inválida` : null,
    marks.repeated ? `${plural(marks.repeated, 'repetida no mesmo dia', 'repetidas no mesmo dia')}` : null,
  ].filter(Boolean)
  const lines = [
    'Suplementos e remédios',
    row('itens do regime', supplements.source, supplements.migrated, `supplements/praxis_* (${plural(supplements.medications, 'remédio', 'remédios')}, ${plural(supplements.migrated - supplements.medications, 'suplemento', 'suplementos')}; ${n(supplements.asNeeded)} quando precisar, ${plural(supplements.paused, 'pausado', 'pausados')})`),
    row('marcações', marks.source, marks.marks, `em ${plural(marks.days, 'dia', 'dias')} (supplementDays)${marks.daysMerged ? ` · ${n(marks.daysMerged)} dias já tinham marcação do app` : ''} + stats/supplements refeito (${plural(report.supplementStatsItems, 'item', 'itens')})`),
  ]
  if (skipped.length) lines.push(`      fora: ${skipped.join('; ')}`)
  if (outMarks.length) lines.push(`      marcações fora: ${outMarks.join(' · ')}`)
  const unknown = [
    supplements.unknownMoment ? `${n(supplements.unknownMoment)} sem momento conhecido viram "Qualquer hora"` : null,
    supplements.unknownFrequency ? `${n(supplements.unknownFrequency)} sem frequência conhecida viram "Quando precisar"` : null,
    supplements.clipped ? `${plural(supplements.clipped, 'item com texto cortado', 'itens com texto cortado')} no limite do app` : null,
  ].filter(Boolean)
  if (unknown.length) lines.push(`      ${unknown.join(' · ')}`)
  return lines
}

function printWrites(writes) {
  const counts = writes.reduce((acc, item) => ((acc[item.mode] = (acc[item.mode] ?? 0) + 1), acc), {})
  console.log(`Gravações: ${n(writes.length)} (${n(counts.set ?? 0)} praxis_*, ${n(counts.guarded ?? 0)} sem prefixo e com guarda, ${n(counts.delete ?? 0)} apagadas) em ${Math.max(1, Math.ceil(writes.length / BATCH_LIMIT))} lote(s) de até ${BATCH_LIMIT}.`)
}

function printPlan({ args, label, uid, userName, report, writes }) {
  const title = { 'dry-run': 'DRY-RUN (nada foi gravado)', apply: 'APPLY' }[args.mode]
  console.log(`Migração Praxis → Jota Fit · ${title}${args.only ? ' · só o regime' : ''}`)
  console.log(`Origem: ${args.input}`)
  console.log(`Destino: ${label} · users/${uid}${userName ? ` (${userName})` : ''}`)
  console.log('')
  if (args.only) {
    for (const line of supplementLines(report)) console.log(line)
    console.log('Só o regime (--only regime): programa, treinos, comida, peso e meta ficam como estão no app.')
    printWrites(writes)
    return
  }
  for (const line of [...trainingLines(report, writes), ...foodLines(report), ...supplementLines(report)]) console.log(line)
  const lost = [
    `${n(report.program.dayNotes)} notas de dia`,
    `${n(report.sessions.setNotes)} notas de série`,
    'RIR e qualidade técnica',
    `${n(report.logs.notes)} notas de registro de comida`,
    `${n(report.meals.notes)} notas de refeição`,
  ]
  if (report.sessions.droppedValues.length) lost.push(`${n(report.sessions.droppedValues.length)} valores fora do tipo de registro (${[...new Set(report.sessions.droppedValues)].join('; ')})`)
  console.log(`Ficam só na Praxis (o app não tem campo): ${lost.join(', ')}.`)
  if (!report.catalogMatches) console.log('Atenção: o catálogo publicado não bate com o export; exercício sem par no catálogo vira exercício próprio.')
  if (report.otherActive.length) console.log(`Atenção: o ponteiro do app aponta para outro programa (${report.otherActive.join(', ')}).`)
  if (report.stale) console.log(`Rodada anterior: ${plural(report.stale, 'documento praxis_* que saiu do export é apagado', 'documentos praxis_* que saíram do export são apagados')}.`)
  printWrites(writes)
}

function printUndo({ args, label, uid, report, writes }) {
  const { counts } = report
  console.log(`Migração Praxis → Jota Fit · UNDO${args.only ? ' · só o regime' : ''}`)
  console.log(`Destino: ${label} · users/${uid}`)
  console.log('')
  if (args.only) {
    console.log(`Apagados (só praxis_*): ${plural(counts.supplements, 'suplemento ou remédio', 'suplementos e remédios')}.`)
    console.log(`Marcações do regime: ${plural(report.marksRemoved, 'marcação praxis_* tirada', 'marcações praxis_* tiradas')}, ${plural(report.markDaysRemoved, 'dia vazio sai', 'dias vazios saem')}; stats/supplements refeito com o que é do app.`)
    console.log('Só o regime (--only regime): programa, treinos, comida, peso e meta ficam como estão no app.')
    return
  }
  const removed = [
    plural(counts.programs, 'programa', 'programas'),
    plural(counts.sessions, 'sessão', 'sessões'),
    plural(counts.exercises, 'exercício próprio', 'exercícios próprios'),
    plural(counts.foods, 'alimento', 'alimentos'),
    plural(counts.meals, 'refeição', 'refeições'),
    plural(counts.supplements, 'suplemento ou remédio', 'suplementos e remédios'),
  ]
  console.log(`Apagados (só praxis_*): ${removed.join(', ')}.`)
  console.log(`Dias de comida: ${plural(report.itemsRemoved, 'item praxis_* tirado', 'itens praxis_* tirados')}; ${plural(report.daysChanged, 'dia fica', 'dias ficam')} com os itens do app, ${plural(report.daysRemoved, 'dia vazio sai', 'dias vazios saem')}.`)
  console.log(`Marcações do regime: ${plural(report.marksRemoved, 'marcação praxis_* tirada', 'marcações praxis_* tiradas')}, ${plural(report.markDaysRemoved, 'dia vazio sai', 'dias vazios saem')}; stats/supplements refeito com o que é do app.`)
  console.log(`Resumos refeitos com ${plural(report.remainingSessions, 'sessão que sobrou', 'sessões que sobraram')}: stats/training, stats/reports, stats/nutrition e ${n(writes.filter((item) => item.path.startsWith('exerciseStats/')).length)} exerciseStats (${n(report.statsRemoved)} apagados).`)
  console.log(`Ficam (sem prefixo praxis_): ${plural(report.keptWeights, 'peso', 'pesos')}, stats/body${report.keptProfile ? ' e a meta (nutrition/profile)' : ''}.`)
}

// ---------- main ----------

const args = parseArgs(process.argv.slice(2))
const { app, label } = connect(args)
const db = app ? getFirestore(app) : null

let uid = args.uid
if (!uid) {
  if (!app) fail('sem conexão não dá para achar o usuário pelo e-mail: use --uid.')
  try {
    uid = (await getAuth(app).getUserByEmail(args.email)).uid
  } catch (error) {
    if (error?.code === 'auth/user-not-found') fail(`Nenhum usuário com o e-mail ${args.email}. A pessoa precisa entrar no app uma vez.`)
    throw error
  }
}

const read = db ? await readExisting(db, uid) : { existing: {}, versions: new Map(), user: null }
if (db && !read.user) fail(`users/${uid} não existe: a pessoa precisa entrar no app uma vez.`)
const userName = read.user?.name ?? ''
const now = Date.now()

if (args.mode === 'undo') {
  const plan = planUndo({ existing: read.existing, now })
  const writes = args.only ? regimeOnly(plan.writes) : plan.writes
  printUndo({ args, label, uid, report: plan.report, writes })
  try {
    const batches = await commit(db, uid, writes, read.versions)
    console.log(`Feito: ${n(writes.length)} gravações em ${n(batches)} lote(s).`)
  } catch (error) {
    conflict(error)
  }
} else {
  const data = readJson(args.input)
  const catalog = readJson(resolve(ROOT, 'public/catalog/exercises.v1.json')).items
  const foodCatalog = readJson(resolve(ROOT, 'public/catalog/foods.v1.json')).items
  const plan = planMigration(data, {
    uid,
    userName,
    catalog,
    curated: CURATED,
    foodCatalog,
    existing: read.existing,
    now,
    includeSmoke: args.includeSmoke,
    replaceProfile: args.replaceProfile,
  })
  const { report } = plan
  const writes = args.only ? regimeOnly(plan.writes) : plan.writes
  if (db && !userName && !args.only) fail(`users/${uid} não tem nome: o programa e a meta são assinados com ele.`)
  printPlan({ args, label, uid, userName, report, writes })
  if (args.mode === 'apply') {
    try {
      const batches = await commit(db, uid, writes, read.versions)
      console.log(`Feito: ${n(writes.length)} gravações em ${n(batches)} lote(s).`)
    } catch (error) {
      conflict(error)
    }
  } else {
    console.log('Nada foi gravado. Para gravar: --apply.')
  }
}

function conflict(error) {
  const code = String(error?.code ?? '')
  if (['9', '6', 'failed-precondition', 'already-exists'].includes(code) || /FAILED_PRECONDITION|ALREADY_EXISTS/.test(error?.message ?? '')) {
    fail('o app gravou nos mesmos documentos durante a migração; o lote que falhou não gravou nada. Rode de novo (é idempotente).', 2)
  }
  throw error
}
