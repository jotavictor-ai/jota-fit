import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'
import { buildPlan } from '../scripts/jf07-backfill-plan.mjs'

const backup = JSON.parse(readFileSync('/root/.hermes/backups/jota-fit/jf07-base.json', 'utf8'))

test('plano do backup local mede 57 pais e 890 filhos sem ID duplicado', () => {
  const plan = buildPlan(backup)
  expect(plan.counts).toEqual({ programs: 2, sessions: 25, foodDays: 30, parents: 57, children: 890, v2Documents: 947, pointers: 1 })
  expect(new Set(plan.children.map((write) => write.path)).size).toBe(890)
  expect(plan.pointers).toHaveLength(1)
})

test('plano recusa dois programas legados ativos para o mesmo dono', () => {
  const owner = Object.keys(backup).find((path) => /\/programs\/[^/]+$/.test(path)).split('/')[1]
  const copy = { ...backup, [`users/${owner}/programs/segundo-ativo`]: {
    ...backup[Object.keys(backup).find((path) => /\/programs\/[^/]+$/.test(path) && backup[path].active)], active: true,
  } }
  expect(() => buildPlan(copy)).toThrow(/ativos/i)
})

test('CLI recusa execução fora do emulador antes de ler ou gravar dados', () => {
  const env = { ...process.env }
  delete env.FIRESTORE_EMULATOR_HOST
  const result = spawnSync(process.execPath, ['scripts/jf07-backfill.mjs', 'dry-run', '--input', '/root/.hermes/backups/jota-fit/jf07-base.json'], { encoding: 'utf8', env })
  expect(result.status).not.toBe(0)
  expect(result.stderr).toMatch(/emulador/i)
})
