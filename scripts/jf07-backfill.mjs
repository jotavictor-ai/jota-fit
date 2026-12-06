#!/usr/bin/env node
// Migração JF-07: emulador por padrão; produção só com --production jota-fitnessapp --i-have-a-verified-backup e credencial de admin.
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { initializeApp, deleteApp, applicationDefault } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { buildPlan } from './jf07-backfill-plan.mjs'

const [mode, ...args] = process.argv.slice(2)
const inputIndex = args.indexOf('--input')
const input = inputIndex < 0 ? null : args[inputIndex + 1]
// Produção só com as três travas juntas: projeto exato, confirmação literal e credencial de admin.
const prodIndex = args.indexOf('--production')
const production = prodIndex >= 0 ? args[prodIndex + 1] : null
const host = process.env.FIRESTORE_EMULATOR_HOST ?? ''
if (production) {
  if (production !== 'jota-fitnessapp' || !args.includes('--i-have-a-verified-backup')
    || !process.env.GOOGLE_APPLICATION_CREDENTIALS || host || mode === 'seed') {
    console.error('JF-07: produção exige --production jota-fitnessapp, --i-have-a-verified-backup, GOOGLE_APPLICATION_CREDENTIALS, sem emulador e sem seed.')
    process.exit(2)
  }
} else if (!/^(127\.0\.0\.1|localhost):[0-9]+$/.test(host)) {
  console.error('JF-07: operação permitida somente no emulador Firestore local.')
  process.exit(2)
}

if (!['seed', 'dry-run', 'apply', 'verify'].includes(mode) || !input || input.startsWith('--')) {
  console.error('Uso: node scripts/jf07-backfill.mjs <seed|dry-run|apply|verify> --input <backup.json> [--production jota-fitnessapp --i-have-a-verified-backup]')
  process.exit(2)
}

const backup = JSON.parse(readFileSync(input, 'utf8'))
const plan = buildPlan(backup)
const app = production
  ? initializeApp({ credential: applicationDefault(), projectId: production }, 'jf07-backfill')
  : initializeApp({ projectId: 'demo-jotafit' }, 'jf07-backfill')
const db = getFirestore(app)

function convert(value) {
  if (Array.isArray(value)) return value.map(convert)
  if (value && typeof value === 'object') {
    if (Object.keys(value).length === 1 && typeof value._ts === 'string') return Timestamp.fromDate(new Date(value._ts))
    return Object.fromEntries(Object.entries(value).map(([key, part]) => [key, convert(part)]))
  }
  return value
}

function comparable(value) {
  if (value instanceof Timestamp) return { _ts: value.toDate().toISOString() }
  if (Array.isArray(value)) return value.map(comparable)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, part]) => [key, comparable(part)]))
  return value
}

const equal = (left, right) => isDeepStrictEqual(comparable(left), comparable(right))

async function getMany(refs) {
  const result = []
  for (let offset = 0; offset < refs.length; offset += 200) result.push(...await db.getAll(...refs.slice(offset, offset + 200)))
  return result
}

async function writeMissing(writes) {
  for (let offset = 0; offset < writes.length; offset += 400) {
    const batch = db.batch()
    for (const write of writes.slice(offset, offset + 400)) batch.set(db.doc(write.path), convert(write.data))
    await batch.commit()
  }
}

async function seed() {
  if ((await db.listCollections()).length) throw new Error('Emulador não está vazio; seed recusado.')
  await writeMissing(Object.entries(backup).map(([path, data]) => ({ path, data })))
  console.log(`seed: ${Object.keys(backup).length} documentos no emulador`)
}

async function dryRun() {
  const snaps = await getMany(plan.parents.map((entry) => db.doc(entry.path)))
  if (snaps.some((snap) => !snap.exists)) throw new Error('Pai do backup ausente no emulador.')
  console.log(`dry-run: ${plan.counts.parents} pais, ${plan.counts.children} filhos, ${plan.counts.v2Documents} documentos v2, ${plan.counts.pointers} ponteiro`)
}

async function apply() {
  let pendingParents = 0
  let writtenChildren = 0
  for (const parent of plan.parents) {
    const ref = db.doc(parent.path)
    const current = await ref.get()
    if (!current.exists) throw new Error(`Pai ausente: ${parent.path}`)
    const isV2 = current.data().schemaVersion === 2
    if (!equal(current.data(), convert(isV2 ? parent.data : parent.source))) throw new Error(`Pai divergente: ${parent.path}`)
    const children = plan.children.filter((child) => child.path.startsWith(`${parent.path}/`))
    const snaps = await getMany(children.map((child) => db.doc(child.path)))
    const missing = []
    children.forEach((child, index) => {
      if (!snaps[index].exists) missing.push(child)
      else if (!equal(snaps[index].data(), convert(child.data))) throw new Error(`Filho divergente: ${child.path}`)
    })
    await writeMissing(missing)
    writtenChildren += missing.length
    if (!isV2) {
      pendingParents += 1
      await db.runTransaction(async (tx) => {
        const latest = await tx.get(ref)
        if (!equal(latest.data(), convert(parent.source))) throw new Error(`Pai alterado durante apply: ${parent.path}`)
        tx.set(ref, convert(parent.data))
      })
    }
  }
  for (const pointer of plan.pointers) {
    const ref = db.doc(pointer.path)
    await db.runTransaction(async (tx) => {
      const profile = await tx.get(ref)
      if (!profile.exists) throw new Error(`Perfil ausente: ${pointer.path}`)
      const current = profile.data().activeProgramId ?? null
      if (current && current !== pointer.activeProgramId) throw new Error(`Ponteiro divergente: ${pointer.path}`)
      if (!current) tx.update(ref, { activeProgramId: pointer.activeProgramId })
    })
  }
  console.log(`apply: ${pendingParents} pais pendentes, ${writtenChildren} filhos v2 escritos, ${plan.counts.children} filhos v2 esperados`)
}

async function actualChildren() {
  const docs = []
  for (const name of ['days', 'items', 'exercises', 'sets']) {
    const snap = await db.collectionGroup(name).get()
    docs.push(...snap.docs.filter((item) => /^users\/[^/]+\/(programs|sessions|foodDays)\//.test(item.ref.path)))
  }
  return docs
}

async function verify() {
  const expected = new Set(plan.children.map((item) => item.path))
  const backedUpParents = new Set(plan.parents.map((item) => item.path))
  const actual = await actualChildren()
  const parentIsV2 = new Map()
  async function hasV2Parent(path) {
    if (!parentIsV2.has(path)) {
      const snap = await db.doc(path).get()
      parentIsV2.set(path, snap.exists && snap.data().schemaVersion === 2)
    }
    return parentIsV2.get(path)
  }
  const orphans = []
  for (const item of actual) {
    if (expected.has(item.ref.path)) continue
    const parts = item.ref.path.split('/')
    const parent = parts.slice(0, 4).join('/')
    if (backedUpParents.has(parent) || !await hasV2Parent(parent)
      || (parts.length === 8 && !await hasV2Parent(parts.slice(0, 6).join('/')))) orphans.push(item)
  }
  for (let offset = 0; offset < orphans.length; offset += 400) {
    const batch = db.batch()
    for (const item of orphans.slice(offset, offset + 400)) batch.delete(item.ref)
    await batch.commit()
  }
  const parents = await getMany(plan.parents.map((item) => db.doc(item.path)))
  plan.parents.forEach((entry, index) => {
    if (!parents[index].exists || !equal(parents[index].data(), convert(entry.data))) throw new Error(`Pai v2 divergente: ${entry.path}`)
  })
  const children = await getMany(plan.children.map((item) => db.doc(item.path)))
  plan.children.forEach((entry, index) => {
    if (!children[index].exists || !equal(children[index].data(), convert(entry.data))) throw new Error(`Filho v2 divergente: ${entry.path}`)
  })
  for (const pointer of plan.pointers) {
    const profile = await db.doc(pointer.path).get()
    if (profile.data()?.activeProgramId !== pointer.activeProgramId) throw new Error(`Ponteiro divergente: ${pointer.path}`)
  }
  console.log(`verify: ${plan.counts.parents} pais e ${plan.counts.children} filhos íntegros; ${orphans.length} ${orphans.length === 1 ? 'órfão removido' : 'órfãos removidos'}`)
}

try {
  if (mode === 'seed') await seed()
  if (mode === 'dry-run') await dryRun()
  if (mode === 'apply') await apply()
  if (mode === 'verify') await verify()
} catch (error) {
  console.error(`JF-07: ${error.message}`)
  process.exitCode = 1
} finally {
  await deleteApp(app)
}
