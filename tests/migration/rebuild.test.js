// Recálculo dos resumos no emulador (npm run test:migration): roda scripts/rebuild-stats.mjs de verdade
// (--dry-run, --apply duas vezes, --all) e confere com o SDK cliente, com as regras ligadas, que o dono lê
// e consegue regravar cada resumo como o app grava.
import { execFile } from 'node:child_process'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore'
import { sumTotals } from '../../src/lib/food/totals.js'
import { localDateKey, addDays } from '../../src/lib/training/dates.js'
import { sessionTotals } from '../../src/lib/training/metrics.js'
import { applyToTrainingStats } from '../../src/lib/training/stats.js'
import { createEnv } from '../rules/setup.js'

const run = promisify(execFile)
const ROOT = resolve(import.meta.dirname, '../..')
const SCRIPT = resolve(ROOT, 'scripts/rebuild-stats.mjs')
const TODAY = localDateKey(Date.now(), 'America/Fortaleza')
const past = Timestamp.fromDate(new Date('2026-10-01T12:00:00Z'))

let env

async function rebuild(flags) {
  const { stdout } = await run(process.execPath, [SCRIPT, '--emulator', ...flags], { env: { ...process.env, GCLOUD_PROJECT: 'demo-jotafit' } })
  return stdout
}

const bench = { itemId: 'i1', exerciseId: 'barbell-bench-press', ex: { name: 'Supino reto com barra', group: 'Peito', primary: ['chest'], secondary: ['triceps'], view: 'anterior', focus: 'upper', equipment: 'Barra', tracking: 'weight_reps' }, target: { sets: 2, restSec: 90 } }

function sessionDoc(dayId, date, sets, extra = {}) {
  const exercises = [{ ...bench, sets: sets.map(([weightKg, reps]) => ({ type: 'work', weightKg, reps, done: true, doneAt: 1 })) }]
  const startedAt = Timestamp.fromDate(new Date(`${date}T21:00:00Z`))
  return {
    programId: 'p1', programName: 'Força', dayId, dayName: dayId === 'dA' ? 'Treino A' : 'Treino B', status: 'done', startedAt, finishedAt: startedAt, durationSec: 3000, date, retro: false, note: null,
    exercises, totals: sessionTotals(exercises), prs: [], muscles: ['chest'], previous: null, createdAt: past, updatedAt: past, ...extra,
  }
}

const foodItem = (id, kcal) => ({ id, slot: 'almoco', foodId: 'f', name: 'Prato', brand: null, qty: { servings: 1 }, per: { label: '1 prato', grams: null, kcal, proteinG: 40, carbsG: 0, fatG: 0, fiberG: 0 }, kcal, proteinG: 40, carbsG: 0, fatG: 0, fiberG: 0, source: 'proprio', createdAt: 1 })

// Ana com programa de 2 dias, 3 sessões, 2 dias de comida, meta e o stats/training de antes da fase 5
// (sem programs); Beto sem nada; Caio só com comida.
async function seed() {
  const dates = [addDays(TODAY, -9), addDays(TODAY, -7), addDays(TODAY, -2)]
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    for (const [uid, name] of [['ana', 'Ana'], ['beto', 'Beto'], ['caio', 'Caio']]) {
      await setDoc(doc(db, 'users', uid), { name, email: `${uid}@jotafit.test`, photoURL: null, role: 'aluno', createdAt: past, updatedAt: past })
    }
    await setDoc(doc(db, 'users', 'ana', 'programs', 'p1'), { name: 'Força', goal: null, active: true, createdBy: 'ana', createdByName: 'Ana', days: [{ id: 'dA', name: 'Treino A', items: [] }, { id: 'dB', name: 'Treino B', items: [] }], videoUrls: [], createdAt: past, updatedAt: past })
    const sessions = [sessionDoc('dA', dates[0], [[40, 10]]), sessionDoc('dB', dates[1], [[42.5, 8], [42.5, 8]]), sessionDoc('dA', dates[2], [[45, 6]], { durationSec: null, retro: true })]
    let legacy = null
    for (const [index, data] of sessions.entries()) {
      await setDoc(doc(db, 'users', 'ana', 'sessions', `s${index}`), data)
      legacy = applyToTrainingStats(legacy, { ...data, id: `s${index}` }, TODAY)
    }
    delete legacy.programs
    await setDoc(doc(db, 'users', 'ana', 'stats', 'training'), { ...legacy, updatedAt: past })
    await setDoc(doc(db, 'users', 'ana', 'nutrition', 'profile'), { sex: null, birthYear: null, heightCm: null, activity: null, goal: 'manter', targetKcal: 2000, targetProteinG: 140, targetCarbsG: 200, targetFatG: 60, targetFiberG: 25, targetWaterMl: 2500, targetWeightKg: null, setBy: 'ana', setByName: 'Ana', updatedAt: past })
    for (const [uid, date, items] of [['ana', addDays(TODAY, -1), [foodItem('a1', 1100), foodItem('a2', 950)]], ['ana', addDays(TODAY, -3), [foodItem('a3', 2600)]], ['caio', addDays(TODAY, -1), [foodItem('c1', 1800)]]]) {
      await setDoc(doc(db, 'users', uid, 'foodDays', date), { date, items, waterMl: 0, totals: sumTotals(items), updatedAt: past })
    }
  })
  return dates
}

async function stats(uid) {
  const out = {}
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const snap of (await getDocs(collection(ctx.firestore(), 'users', uid, 'stats'))).docs) {
      const data = { ...snap.data() }
      delete data.updatedAt
      out[snap.id] = data
    }
  })
  return out
}

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
})

afterAll(async () => {
  await env?.cleanup()
})

describe('rebuild-stats no emulador', () => {
  test('dry-run (padrão) só mostra o que muda: nada é gravado', async () => {
    await seed()
    const before = await stats('ana')
    const out = await rebuild(['--uid', 'ana'])
    expect(out).toContain('DRY-RUN')
    expect(out).toContain('stats/training   muda programs')
    expect(out).toContain('stats/reports    novo · 3 sessões')
    expect(out).toContain('stats/nutrition  novo · 2 dias com comida')
    expect(await stats('ana')).toEqual(before)
  })

  test('--apply grava os resumos; rodar de novo não grava nada (idempotente)', async () => {
    const dates = await seed()
    expect(await rebuild(['--uid', 'ana', '--apply'])).toContain('Feito: 3 resumos gravados.')
    const first = await stats('ana')
    // O resumo antigo omitia lastCompleted. O recálculo também recompõe a última sessão usada na rotação.
    expect(first.training.programs).toEqual({
      p1: {
        days: 2, counts: { dA: 2, dB: 1 }, since: dates[0], last: dates[2],
        lastCompleted: { id: 's2', programId: 'p1', dayId: 'dA', dayName: 'Treino A', date: dates[2] },
      },
    })
    expect(first.reports.total).toMatchObject({ sessions: 3, sets: 4, timed: 2, durationSec: 6000 })
    expect(first.reports.days[dates[1]]).toEqual([{ id: 's1', name: 'Treino B' }])
    expect(first.nutrition.days).toEqual({
      [addDays(TODAY, -3)]: { kcal: 2600, proteinG: 40, goalKcal: 2000, inTarget: false },
      [addDays(TODAY, -1)]: { kcal: 2050, proteinG: 80, goalKcal: 2000, inTarget: true },
    })
    const again = await rebuild(['--uid', 'ana', '--apply'])
    expect(again).toContain('Feito: 0 resumos gravados.')
    expect(again).toContain('igual (nada a gravar)')
    expect(await stats('ana')).toEqual(first)
  })

  test('cada resumo gravado passa nas regras do app quando o dono regrava (como o app faz)', async () => {
    await seed()
    await rebuild(['--uid', 'ana', '--apply'])
    const db = env.authenticatedContext('ana', { email: 'ana@jotafit.test' }).firestore()
    for (const name of ['training', 'reports', 'nutrition']) {
      const ref = doc(db, 'users', 'ana', 'stats', name)
      const data = (await assertSucceeds(getDoc(ref))).data()
      await assertSucceeds(setDoc(ref, { ...data, updatedAt: serverTimestamp() }))
    }
  })

  test('--all passa por todos; quem não tem nada não ganha documento vazio', async () => {
    await seed()
    const out = await rebuild(['--all', '--apply'])
    expect(out).toContain('3 usuários')
    expect(Object.keys(await stats('ana')).sort()).toEqual(['nutrition', 'reports', 'training'])
    expect(await stats('beto')).toEqual({})
    expect(Object.keys(await stats('caio'))).toEqual(['nutrition'])
  })
})
