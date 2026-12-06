import { execFileSync } from 'node:child_process'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const input = '/root/.hermes/backups/jota-fit/jf07-base.json'
const backup = JSON.parse((await import('node:fs')).readFileSync(input, 'utf8'))
const owner = Object.keys(backup).find((path) => /\/programs\/[^/]+$/.test(path)).split('/')[1]
const program = Object.keys(backup).find((path) => path.startsWith(`users/${owner}/programs/`))
let app
let db

function run(mode) {
  return execFileSync(process.execPath, ['scripts/jf07-backfill.mjs', mode, '--input', input], { cwd: process.cwd(), encoding: 'utf8', env: process.env })
}

beforeAll(async () => {
  // Os outros testes de migração limpam antes de cada caso, não depois; o seed exige emulador vazio.
  const host = process.env.FIRESTORE_EMULATOR_HOST
  const response = await fetch(`http://${host}/emulator/v1/projects/demo-jotafit/databases/(default)/documents`, { method: 'DELETE' })
  if (!response.ok) throw new Error(`Falha ao limpar o emulador: ${response.status}`)
  app = initializeApp({ projectId: 'demo-jotafit' }, 'jf07-backfill-test')
  db = getFirestore(app)
})
afterAll(async () => { if (app) await deleteApp(app) })

test('seed, dry-run, apply e verify conservam os 57 pais e geram 890 filhos v2', async () => {
  expect(run('seed')).toContain('415 documentos')
  expect(run('dry-run')).toContain('947 documentos v2')
  expect((await db.doc(program).get()).data().schemaVersion).toBeUndefined()
  expect(run('apply')).toContain('890 filhos v2')
  expect((await db.doc(program).get()).data().schemaVersion).toBe(2)
  expect(run('verify')).toContain('57 pais e 890 filhos íntegros')
  expect(run('apply')).toContain('0 pais pendentes')
  expect(run('verify')).toContain('0 órfãos removidos')
}, 120000)

test('verify remove filho órfão sem alterar os documentos esperados', async () => {
  await db.doc(`${program}/days/00/items/99`).set({ id: 'orphan' })
  expect(run('verify')).toContain('1 órfão removido')
  expect((await db.doc(`${program}/days/00/items/99`).get()).exists).toBe(false)
}, 120000)

test('verify limpa filhos de pai ausente e preserva filhos v2 criados após o backup', async () => {
  const orphan = db.doc(`users/${owner}/sessions/sem-pai/exercises/00`)
  const current = db.doc(`users/${owner}/sessions/novo`)
  const child = current.collection('exercises').doc('00')
  await orphan.set({ id: 'orphan' })
  await current.set({ schemaVersion: 2 })
  await child.set({ id: 'legitimo' })
  expect(run('verify')).toContain('1 órfão removido')
  expect((await orphan.get()).exists).toBe(false)
  expect((await child.get()).exists).toBe(true)
}, 120000)

test('verify recusa filho esperado adulterado', async () => {
  const ref = db.doc(`${program}/days/00/items/00`)
  await ref.update({ sets: 999 })
  expect(() => run('verify')).toThrow()
}, 120000)
