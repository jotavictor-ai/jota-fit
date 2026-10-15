#!/usr/bin/env node
// Recálculo dos resumos (fase 5): stats/training, stats/reports (relatórios) e stats/nutrition (aderência da
// dieta) a partir das sessões, dos dias de comida, dos programas e da meta de cada usuário. A conta é feita
// por src/lib/reports/rebuild.js com as funções do próprio app; aqui só a leitura e a gravação.
//
// Uso: node scripts/rebuild-stats.mjs (--uid <uid> | --email <email> | --all) [--dry-run | --apply] [--emulator] [--project <id>]
//
//   --dry-run (padrão)  lê, calcula e mostra o que muda. Não grava nada.
//   --apply             grava só os resumos que mudaram. Idempotente: rodar de novo não grava nada.
//   --all               todos os usuários (users/*), um de cada vez.
//   --emulator          FIRESTORE_EMULATOR_HOST (padrão 127.0.0.1:8080), projeto demo-jotafit.
//
// Credencial (fora do emulador): FIREBASE_SERVICE_ACCOUNT_B64 ou GOOGLE_APPLICATION_CREDENTIALS, como
// scripts/set-role.mjs. Resumo só é gravado se não mudou desde a leitura: se o app gravar no meio, o lote
// daquele usuário falha inteiro e basta rodar de novo. "Hoje" (semana atual, janela de 120 dias da dieta)
// é o dia em Fortaleza.
import { readFileSync } from 'node:fs'
import { cert, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { planRebuild } from '../src/lib/reports/rebuild.js'
import { formatDayMonth, localDateKey } from '../src/lib/training/dates.js'

const TIME_ZONE = 'America/Fortaleza'

function fail(message, code = 1) {
  console.error(`Erro: ${message}`)
  process.exit(code)
}

function parseArgs(argv) {
  const args = { mode: 'dry-run', emulator: false, all: false }
  const modes = { '--dry-run': 'dry-run', '--apply': 'apply' }
  const chosen = []
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (modes[arg]) chosen.push(modes[arg])
    else if (arg === '--emulator') args.emulator = true
    else if (arg === '--all') args.all = true
    else if (['--uid', '--email', '--project'].includes(arg)) {
      const value = argv[i + 1]
      if (!value || value.startsWith('--')) fail(`${arg} precisa de um valor.`)
      args[arg.slice(2)] = value
      i += 1
    } else fail(`argumento desconhecido: ${arg}`)
  }
  if (chosen.length > 1) fail('escolha um só: --dry-run ou --apply.')
  if (chosen.length) args.mode = chosen[0]
  const targets = [args.uid, args.email, args.all].filter(Boolean).length
  if (targets !== 1) fail('uso: node scripts/rebuild-stats.mjs (--uid <uid> | --email <email> | --all) [--dry-run | --apply] [--emulator]')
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

function connect(args) {
  if (args.emulator) {
    process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080'
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099'
    const projectId = args.project ?? process.env.GCLOUD_PROJECT ?? 'demo-jotafit'
    return { app: initializeApp({ projectId }), label: `emulador ${process.env.FIRESTORE_EMULATOR_HOST} · projeto ${projectId}` }
  }
  if (process.env.FIRESTORE_EMULATOR_HOST) fail('FIRESTORE_EMULATOR_HOST está definido: use --emulator (ou tire a variável para falar com a produção).')
  const account = credential()
  if (!account) fail('Defina FIREBASE_SERVICE_ACCOUNT_B64 ou GOOGLE_APPLICATION_CREDENTIALS (ou use --emulator).')
  const projectId = args.project ?? account.project_id
  return { app: initializeApp({ credential: cert(account), projectId }), label: `PRODUÇÃO · projeto ${projectId}` }
}

const toMs = (value) => (value?.toMillis ? value.toMillis() : (value ?? null))

// Tudo o que a conta precisa e a versão (updateTime) de cada resumo, para gravar só se ninguém mexeu. As
// leituras saem de um snapshot só (transação somente leitura): treino ou comida gravados depois dele mudam
// também o resumo (mesmo batch no app), e a guarda de versão recusa o lote.
async function readUser(db, uid) {
  const user = db.doc(`users/${uid}`)
  const stats = user.collection('stats')
  const docs = await db.runTransaction(
    async (tx) => {
      const profileDoc = await tx.get(user)
      const rest = await Promise.all([
        tx.get(user.collection('sessions')),
        tx.get(user.collection('foodDays')),
        tx.get(user.collection('programs')),
        tx.get(user.collection('nutrition').doc('profile')),
        tx.get(stats.doc('training')),
        tx.get(stats.doc('reports')),
        tx.get(stats.doc('nutrition')),
      ])
      return [profileDoc, ...rest]
    },
    { readOnly: true },
  )
  const [profileDoc, sessions, foodDays, programs, nutritionProfile, training, reports, nutrition] = docs
  const versions = new Map()
  const existing = {}
  for (const [name, snap] of [['training', training], ['reports', reports], ['nutrition', nutrition]]) {
    if (!snap.exists) continue
    versions.set(`stats/${name}`, snap.updateTime)
    existing[name] = snap.data()
  }
  return {
    name: profileDoc.exists ? (profileDoc.data().name ?? '') : null,
    input: {
      sessions: sessions.docs.map((snap) => {
        const data = snap.data()
        return { ...data, id: snap.id, startedAt: toMs(data.startedAt), finishedAt: toMs(data.finishedAt) }
      }),
      foodDays: foodDays.docs.map((snap) => ({ ...snap.data(), date: snap.data().date ?? snap.id })),
      programs: programs.docs.map((snap) => ({ id: snap.id, days: snap.data().days ?? [] })),
      profile: nutritionProfile.exists ? nutritionProfile.data() : null,
    },
    existing,
    versions,
  }
}

// Um lote por usuário (3 documentos no máximo). Existente: update com a versão lida (e o que sobrar do
// documento antigo sai); novo: create (falha se o app criou no meio).
async function commit(db, uid, writes, versions, existing) {
  const batch = db.batch()
  for (const write of writes) {
    const ref = db.doc(`users/${uid}/${write.path}`)
    const data = { ...write.data, updatedAt: FieldValue.serverTimestamp() }
    const version = versions.get(write.path)
    if (version) {
      const before = existing[write.path.split('/')[1]] ?? {}
      for (const key of Object.keys(before)) if (!(key in data)) data[key] = FieldValue.delete()
      batch.update(ref, data, { lastUpdateTime: version })
    } else batch.create(ref, data)
  }
  await batch.commit()
}

// ---------- relatório ----------

const n = (value) => new Intl.NumberFormat('pt-BR').format(value ?? 0)
const plural = (count, one, many) => `${n(count)} ${count === 1 ? one : many}`

function describe(write, next) {
  const name = write.path.split('/')[1]
  const what = write.changed ? `muda ${write.changed.join(', ')}` : 'novo'
  if (name === 'training') {
    const programs = Object.keys(next.training.programs ?? {}).length
    return `${what} · ${plural(next.training.totalSessions, 'sessão', 'sessões')} · ${plural(programs, 'programa', 'programas')} com ciclos`
  }
  if (name === 'reports') {
    const { reports } = next
    return `${what} · ${plural(reports.total.sessions, 'sessão', 'sessões')} em ${plural(Object.keys(reports.weeks).length, 'semana', 'semanas')} e ${plural(Object.keys(reports.months).length, 'mês', 'meses')} · ${plural(reports.records.length, 'recorde', 'recordes')} na lista`
  }
  const days = Object.entries(next.nutrition.days).sort(([a], [b]) => (a < b ? -1 : 1))
  const inTarget = days.filter(([, entry]) => entry.inTarget).length
  return `${what} · ${plural(days.length, 'dia com comida', 'dias com comida')}${days.length ? ` desde ${formatDayMonth(days[0][0])}` : ''} · ${n(inTarget)} na meta`
}

const SKIP = { igual: 'igual (nada a gravar)', vazio: 'nada para resumir' }

// ---------- main ----------

const args = parseArgs(process.argv.slice(2))
const { app, label } = connect(args)
const db = getFirestore(app)
const today = localDateKey(Date.now(), TIME_ZONE)

let uids
if (args.all) uids = (await db.collection('users').select().get()).docs.map((snap) => snap.id)
else if (args.uid) uids = [args.uid]
else {
  try {
    uids = [(await getAuth(app).getUserByEmail(args.email)).uid]
  } catch (error) {
    if (error?.code === 'auth/user-not-found') fail(`Nenhum usuário com o e-mail ${args.email}. A pessoa precisa entrar no app uma vez.`)
    throw error
  }
}

console.log(`Recálculo dos resumos · ${args.mode === 'apply' ? 'APPLY' : 'DRY-RUN (nada foi gravado)'}`)
console.log(`Destino: ${label} · hoje ${today} (${TIME_ZONE}) · ${plural(uids.length, 'usuário', 'usuários')}`)

let total = 0
let failed = 0
for (const uid of uids) {
  const read = await readUser(db, uid)
  if (read.name === null) {
    console.log(`\nusers/${uid}: não existe, fica de fora.`)
    continue
  }
  const { writes, skipped, next } = planRebuild({ ...read.input, existing: read.existing, today })
  console.log(`\nusers/${uid}${read.name ? ` (${read.name})` : ''}`)
  console.log(`  ${plural(next.sessions, 'sessão concluída', 'sessões concluídas')} · ${plural(read.input.foodDays.length, 'dia de comida', 'dias de comida')} · ${plural(read.input.programs.length, 'programa', 'programas')}`)
  for (const write of writes) console.log(`  ${write.path.padEnd(16)} ${describe(write, next)}`)
  for (const [name, reason] of Object.entries(skipped)) console.log(`  ${`stats/${name}`.padEnd(16)} ${SKIP[reason]}`)
  total += writes.length
  if (args.mode !== 'apply' || !writes.length) continue
  try {
    await commit(db, uid, writes, read.versions, read.existing)
    console.log(`  gravado: ${plural(writes.length, 'resumo', 'resumos')}`)
  } catch (error) {
    const code = String(error?.code ?? '')
    if (!['9', '6', 'failed-precondition', 'already-exists'].includes(code) && !/FAILED_PRECONDITION|ALREADY_EXISTS/.test(error?.message ?? '')) throw error
    failed += 1
    console.log('  o app gravou nesses resumos durante o recálculo: nada deste usuário foi gravado. Rode de novo.')
  }
}

console.log('')
if (args.mode === 'apply') console.log(failed ? `Feito com ${n(failed)} usuário(s) para rodar de novo.` : `Feito: ${plural(total, 'resumo gravado', 'resumos gravados')}.`)
else console.log(total ? `${plural(total, 'resumo mudaria', 'resumos mudariam')}. Para gravar: --apply.` : 'Tudo igual: nada a gravar.')
if (failed) process.exit(2)
