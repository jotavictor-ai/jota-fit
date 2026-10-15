// Migração da Praxis no emulador (npm run test:migration): roda o script de verdade (--dry-run, --apply duas
// vezes, --undo) e confere com o SDK cliente, com as regras ligadas, que o dono lê o que o app precisa e que
// cada documento gravado passa nas regras de escrita do app.
import { execFile } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { assertSucceeds } from '@firebase/rules-unit-testing'
import { arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, increment, limit, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch } from 'firebase/firestore'
import { pickActive } from '../../src/lib/program/model.js'
import { sumTotals } from '../../src/lib/food/totals.js'
import { windowStart } from '../../src/lib/reports/nutrition.js'
import { windowStartMonth } from '../../src/lib/supplements/history.js'
import { localDateKey } from '../../src/lib/training/dates.js'
import { todayPlan } from '../../src/lib/training/today.js'
import { createEnv } from '../rules/setup.js'

const run = promisify(execFile)
const ROOT = resolve(import.meta.dirname, '../..')
const SCRIPT = resolve(ROOT, 'scripts/migrate-praxis.mjs')
const FIXTURE = resolve(ROOT, 'tests/migration/praxis-mini.json')
const UID = 'joao'
const NAME = 'João Victor'
const PROGRAM = 'praxis_14343269-f65e-4cf1-9e51-eda8eff40431'
const COLLECTIONS = ['programs', 'sessions', 'exercises', 'foods', 'meals', 'foodDays', 'weights', 'exerciseStats', 'stats', 'nutrition', 'supplements', 'supplementDays']
const past = Timestamp.fromDate(new Date('2026-10-14T21:00:00Z'))
// A aderência guarda os últimos 120 dias contados de hoje: os dias do recorte (julho de 2026) saem dela com o tempo.
const inNutritionWindow = (dates) => dates.filter((date) => date >= windowStart(localDateKey(Date.now(), 'America/Fortaleza')))
// O resumo do regime guarda 12 meses: os meses do recorte (agosto de 2026) também saem dele com o tempo.
const inSupplementWindow = (months) => months.filter((month) => month >= windowStartMonth(localDateKey(Date.now(), 'America/Fortaleza')))
const monthsOf = (item) => Object.keys(item?.monthDays ?? {}).sort()

let env

async function migrate(flags = [], input = FIXTURE) {
  const { stdout } = await run(process.execPath, [SCRIPT, '--input', input, '--uid', UID, '--emulator', ...flags], {
    env: { ...process.env, GCLOUD_PROJECT: 'demo-jotafit' },
  })
  return stdout
}

// Tudo o que há em users/joao, sem as regras: caminho -> dados (updatedAt fora, ele muda a cada gravação).
async function dump() {
  const out = {}
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    for (const name of COLLECTIONS) {
      for (const snap of (await getDocs(collection(db, 'users', UID, name))).docs) {
        const data = { ...snap.data() }
        delete data.updatedAt
        out[`${name}/${snap.id}`] = data
      }
    }
  })
  return out
}

const owner = () => env.authenticatedContext(UID, { email: 'joao@jotafit.test' }).firestore()
const praxis = (docs, name) => Object.keys(docs).filter((path) => path.startsWith(`${name}/praxis_`))

// O que o João já tinha no app antes da migração.
const appItem = {
  id: 'itapp',
  slot: 'jantar',
  foodId: 'f-app',
  name: 'Sopa de legumes',
  brand: null,
  qty: { servings: 1 },
  per: { label: '1 prato', grams: null, kcal: 180, proteinG: 8, carbsG: 25, fatG: 4, fiberG: 5 },
  kcal: 180,
  proteinG: 8,
  carbsG: 25,
  fatG: 4,
  fiberG: 5,
  source: 'proprio',
  createdAt: 1752100000000,
}

const appSession = {
  programId: 'p-app',
  programName: 'Treino do app',
  dayId: 'd-app',
  dayName: 'Treino A',
  status: 'done',
  startedAt: Timestamp.fromDate(new Date('2026-10-14T20:00:00Z')),
  finishedAt: Timestamp.fromDate(new Date('2026-10-14T21:00:00Z')),
  durationSec: 3600,
  date: '2026-10-14',
  retro: false,
  note: null,
  exercises: [
    {
      itemId: 'i1',
      exerciseId: 'dumbbell-lateral-raise',
      ex: { name: 'Elevação lateral com halteres', group: 'Ombros', primary: ['front-deltoids'], secondary: [], view: 'anterior', focus: 'upper', equipment: 'Halter', tracking: 'weight_reps' },
      target: { sets: 2, restSec: 60, repMin: 10, repMax: 12 },
      sets: [{ type: 'work', weightKg: 16, reps: 10, done: true, doneAt: 1760472000000 }],
    },
  ],
  totals: { volumeKg: 160, sets: 1, reps: 10, durationSec: 0 },
  prs: [],
  muscles: ['front-deltoids'],
  previous: null,
  createdAt: past,
  updatedAt: past,
}

async function seedApp() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'users', UID), { name: NAME, email: 'joao@jotafit.test', photoURL: null, role: 'personal', createdAt: past, updatedAt: past })
    await setDoc(doc(db, 'users', UID, 'foodDays', '2026-07-09'), { date: '2026-07-09', items: [appItem], waterMl: 500, totals: sumTotals([appItem]), updatedAt: past })
    await setDoc(doc(db, 'users', UID, 'sessions', 'app1'), appSession)
    await setDoc(doc(db, 'users', UID, 'foods', 'f-app'), { name: 'Sopa de legumes', brand: null, servingLabel: '1 prato', servingGrams: null, kcal: 180, proteinG: 8, carbsG: 25, fatG: 4, fiberG: 5, barcode: null, favorite: false, source: 'proprio', createdAt: past, updatedAt: past })
  })
}

beforeAll(async () => {
  env = await createEnv()
})

beforeEach(async () => {
  await env.clearFirestore()
  await seedApp()
})

afterAll(async () => {
  await env?.cleanup()
})

describe('migrate-praxis no emulador', () => {
  test('dry-run (padrão) só calcula: o destino fica igual', async () => {
    const before = await dump()
    const out = await migrate()
    expect(out).toContain('DRY-RUN')
    expect(out).toContain('Hoje: Pull 1 — Principal (front lever)')
    expect(await dump()).toEqual(before)
  })

  test('--apply grava as contagens; rodar de novo não duplica nem muda nada', async () => {
    const out = await migrate(['--apply'])
    expect(out).toMatch(/Feito: \d+ gravações em 1 lote/)
    const first = await dump()
    expect(praxis(first, 'programs')).toEqual([`programs/${PROGRAM}`])
    expect(praxis(first, 'sessions')).toHaveLength(4)
    expect(praxis(first, 'exercises')).toHaveLength(1)
    expect(praxis(first, 'foods')).toHaveLength(6)
    expect(praxis(first, 'meals')).toHaveLength(2)
    expect(Object.keys(first).filter((path) => path.startsWith('foodDays/')).sort()).toEqual(['foodDays/2026-07-09', 'foodDays/2026-07-20'])
    expect(first['weights/2026-07-09']).toMatchObject({ weightKg: 80 })
    expect(first['nutrition/profile']).toMatchObject({ setBy: UID, setByName: NAME, targetKcal: 2400 })
    expect(first['stats/training']).toMatchObject({ totalSessions: 5, lastSession: { id: 'app1' } })
    // Relatórios e aderência (fase 5) refeitos junto, com as sessões e os dias do app.
    expect(first['stats/reports'].total).toMatchObject({ sessions: 5 })
    expect(Object.keys(first['stats/nutrition']?.days ?? {}).sort()).toEqual(inNutritionWindow(['2026-07-09', '2026-07-20']))
    // Regime (fase 10): 3 itens (o arquivado fica fora), 4 marcações em 2 dias e o resumo do mês.
    expect(praxis(first, 'supplements')).toEqual(['supplements/praxis_regimen_cha', 'supplements/praxis_regimen_creatina', 'supplements/praxis_regimen_remedio'])
    expect(first['supplements/praxis_regimen_remedio']).toMatchObject({ kind: 'medicamento', moment: 'noite', schedule: { type: 'diario' }, active: true })
    expect(Object.keys(first).filter((path) => path.startsWith('supplementDays/')).sort()).toEqual(['supplementDays/2026-08-21', 'supplementDays/2026-08-22'])
    expect(Object.keys(first['supplementDays/2026-08-22'].taken).sort()).toEqual(['praxis_regimen_cha', 'praxis_regimen_remedio'])
    expect(monthsOf(first['stats/supplements']?.items?.praxis_regimen_remedio)).toEqual(inSupplementWindow(['2026-08']))
    await migrate(['--apply'])
    expect(await dump()).toEqual(first)
  })

  test('o dono lê pelo SDK cliente (regras ligadas) e o app acha programa, Hoje, histórico e o dia', async () => {
    await migrate(['--apply'])
    const db = owner()
    const programs = await assertSucceeds(getDocs(query(collection(db, 'users', UID, 'programs'), where('active', '==', true), limit(5))))
    const program = pickActive(programs.docs.map((snap) => ({ id: snap.id, ...snap.data() })))
    expect(program.id).toBe(PROGRAM)
    expect(program.days.map((day) => day.name)).toEqual(['Pull 1 — Principal (front lever)', 'Legs — Principal'])
    const stats = (await assertSucceeds(getDoc(doc(db, 'users', UID, 'stats', 'training')))).data()
    // O último treino é o do app (outro programa): o Hoje volta para o primeiro dia do programa da Praxis.
    expect(todayPlan({ program, stats, activeSession: null, today: '2026-10-15' }).day.name).toBe('Pull 1 — Principal (front lever)')
    const history = await assertSucceeds(getDocs(query(collection(db, 'users', UID, 'sessions'), orderBy('date', 'desc'), limit(30))))
    expect(history.docs.filter((snap) => snap.data().status === 'done')).toHaveLength(5)
    const day = (await assertSucceeds(getDoc(doc(db, 'users', UID, 'foodDays', '2026-07-09')))).data()
    expect(day.items[0]).toEqual(appItem)
    expect(day.items).toHaveLength(6)
    expect(day.totals).toEqual(sumTotals(day.items))
    expect(day.waterMl).toBe(500)
    const lateral = (await assertSucceeds(getDoc(doc(db, 'users', UID, 'exerciseStats', 'dumbbell-lateral-raise')))).data()
    expect(lateral).toMatchObject({ count: 3, last: { sessionId: 'app1' } })
    await assertSucceeds(getDoc(doc(db, 'users', UID, 'stats', 'body')))
    await assertSucceeds(getDoc(doc(db, 'users', UID, 'nutrition', 'profile')))
    await assertSucceeds(getDocs(collection(db, 'users', UID, 'meals')))
    await assertSucceeds(getDocs(collection(db, 'users', UID, 'foods')))
    const supplements = await assertSucceeds(getDocs(collection(db, 'users', UID, 'supplements')))
    expect(supplements.docs.map((snap) => snap.data().name).sort()).toEqual(['Chá calmante', 'Creatina', 'Remédio de uso contínuo'])
    await assertSucceeds(getDoc(doc(db, 'users', UID, 'supplementDays', '2026-08-21')))
    await assertSucceeds(getDoc(doc(db, 'users', UID, 'stats', 'supplements')))
  })

  test('cada documento gravado passa nas regras de escrita do app (regravado pelo dono)', async () => {
    await migrate(['--apply'])
    const written = await dump()
    const db = owner()
    for (const path of Object.keys(written)) {
      const [name, id] = path.split('/')
      if (!path.includes('praxis_') && !['foodDays', 'weights', 'exerciseStats', 'stats', 'nutrition', 'supplementDays'].includes(name)) continue
      const ref = doc(db, 'users', UID, name, id)
      const data = (await getDoc(ref)).data()
      await assertSucceeds(setDoc(ref, { ...data, updatedAt: serverTimestamp() }))
    }
  })

  test('o app segue usando o que veio da Praxis: lança no dia, edita e apaga a sessão, edita o programa', async () => {
    await migrate(['--apply'])
    const db = owner()
    const item = { ...appItem, id: 'itnovo', createdAt: 1752200000000 }
    await assertSucceeds(
      setDoc(
        doc(db, 'users', UID, 'foodDays', '2026-07-20'),
        { date: '2026-07-20', items: arrayUnion(item), waterMl: increment(250), totals: { kcal: increment(180), proteinG: increment(8), carbsG: increment(25), fatG: increment(4), fiberG: increment(5) }, updatedAt: serverTimestamp() },
        { merge: true },
      ),
    )
    const session = doc(db, 'users', UID, 'sessions', 'praxis_s-pull')
    await assertSucceeds(updateDoc(session, { durationSec: 3300, note: 'Ajustei a duração', updatedAt: serverTimestamp() }))
    const program = doc(db, 'users', UID, 'programs', PROGRAM)
    await assertSucceeds(updateDoc(program, { name: 'PPL (bloco 2)', updatedAt: serverTimestamp() }))
    await assertSucceeds(deleteDoc(session))
    // Marcar hoje um item migrado, como o Hoje faz: o dia e o resumo por delta, no mesmo batch.
    const today = localDateKey(Date.now(), 'America/Fortaleza')
    const batch = writeBatch(db)
    batch.set(doc(db, 'users', UID, 'supplementDays', today), { date: today, taken: { praxis_regimen_creatina: { at: Date.now() } }, updatedAt: serverTimestamp() }, { merge: true })
    batch.set(doc(db, 'users', UID, 'stats', 'supplements'), { items: { praxis_regimen_creatina: { monthDays: { [today.slice(0, 7)]: arrayUnion(today.slice(8)) } } }, updatedAt: serverTimestamp() }, { merge: true })
    await assertSucceeds(batch.commit())
    await assertSucceeds(updateDoc(doc(db, 'users', UID, 'supplements', 'praxis_regimen_cha'), { active: true, updatedAt: serverTimestamp() }))
  })

  test('--undo apaga só os praxis_*, devolve os dias e os resumos ao que o app tinha', async () => {
    await migrate(['--apply'])
    const out = await migrate(['--undo'])
    expect(out).toContain('UNDO')
    const after = await dump()
    for (const name of ['programs', 'sessions', 'exercises', 'foods', 'meals']) expect(praxis(after, name)).toEqual([])
    expect(after['sessions/app1']).toBeTruthy()
    expect(after['foods/f-app']).toBeTruthy()
    expect(after['foodDays/2026-07-09']).toMatchObject({ items: [appItem], waterMl: 500, totals: sumTotals([appItem]) })
    expect(after['foodDays/2026-07-20']).toBeUndefined()
    expect(after['stats/training']).toMatchObject({ totalSessions: 1, lastSession: { id: 'app1' } })
    expect(after['stats/reports'].total.sessions).toBe(1)
    expect(Object.keys(after['stats/nutrition']?.days ?? {})).toEqual(inNutritionWindow(['2026-07-09']))
    expect(after['exerciseStats/dumbbell-lateral-raise']).toMatchObject({ count: 1 })
    expect(after['exerciseStats/front-lever-press']).toBeUndefined()
    // Regime: itens e marcações praxis_* saem; o resumo fica vazio (o app não tinha nada).
    expect(praxis(after, 'supplements')).toEqual([])
    expect(Object.keys(after).filter((path) => path.startsWith('supplementDays/'))).toEqual([])
    expect(after['stats/supplements']).toEqual({ items: {} })
    // Sem prefixo: peso e meta ficam (o relatório avisa).
    expect(after['weights/2026-07-09']).toBeTruthy()
    expect(after['nutrition/profile']).toBeTruthy()
    // E dá para migrar de novo depois do undo.
    await migrate(['--apply'])
    expect(praxis(await dump(), 'sessions')).toHaveLength(4)
  })
})

describe('--only regime (trazer o regime para quem já migrou o resto)', () => {
  test('grava e desfaz só o regime: o programa editado no app depois da primeira rodada fica', async () => {
    await migrate(['--apply'])
    // Depois da primeira rodada, o João editou o programa migrado no app (e o regime ainda não existia).
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await updateDoc(doc(db, 'users', UID, 'programs', PROGRAM), { name: 'PPL editado no app' })
      for (const id of ['praxis_regimen_creatina', 'praxis_regimen_remedio', 'praxis_regimen_cha']) await deleteDoc(doc(db, 'users', UID, 'supplements', id))
      for (const date of ['2026-08-21', '2026-08-22']) await deleteDoc(doc(db, 'users', UID, 'supplementDays', date))
      await deleteDoc(doc(db, 'users', UID, 'stats', 'supplements'))
    })
    const before = await dump()
    const dry = await migrate(['--only', 'regime'])
    expect(dry).toContain('só o regime')
    expect(await dump()).toEqual(before)
    await migrate(['--apply', '--only', 'regime'])
    const after = await dump()
    expect(after[`programs/${PROGRAM}`].name).toBe('PPL editado no app')
    expect(praxis(after, 'supplements')).toHaveLength(3)
    expect(Object.keys(after).filter((path) => path.startsWith('supplementDays/'))).toHaveLength(2)
    const regime = (path) => /^(supplements|supplementDays)\//.test(path) || path === 'stats/supplements'
    for (const path of Object.keys(before)) if (!regime(path)) expect(after[path]).toEqual(before[path])
    // E o undo só do regime tira só ele.
    await migrate(['--undo', '--only', 'regime'])
    const undone = await dump()
    expect(praxis(undone, 'supplements')).toEqual([])
    expect(Object.keys(undone).filter((path) => path.startsWith('supplementDays/'))).toEqual([])
    expect(undone[`programs/${PROGRAM}`].name).toBe('PPL editado no app')
    expect(praxis(undone, 'sessions')).toHaveLength(4)
  })
})

// Export inteiro (fora do git): PRAXIS_EXPORT=.agent-context/data/praxis-export.json npm run test:migration
const EXPORT = process.env.PRAXIS_EXPORT && resolve(ROOT, process.env.PRAXIS_EXPORT)

describe.skipIf(!EXPORT || !existsSync(EXPORT))('export inteiro da Praxis', () => {
  test('contagens do PRD batem e o --apply é idempotente', async () => {
    const source = JSON.parse(readFileSync(EXPORT, 'utf8'))
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await deleteDoc(doc(db, 'users', UID, 'foodDays', '2026-07-09'))
      await deleteDoc(doc(db, 'users', UID, 'sessions', 'app1'))
    })
    await migrate(['--apply'], EXPORT)
    const first = await dump()
    const programs = praxis(first, 'programs')
    expect(programs).toHaveLength(1)
    expect(first[programs[0]].days).toHaveLength(source.workout_days.length)
    expect(praxis(first, 'sessions')).toHaveLength(12)
    const days = Object.keys(first).filter((path) => path.startsWith('foodDays/'))
    expect(days).toHaveLength(new Set(source.food_logs.map((log) => log.date)).size)
    expect(days.reduce((sum, path) => sum + first[path].items.length, 0)).toBe(source.food_logs.length)
    for (const path of days) expect(first[path].totals).toEqual(sumTotals(first[path].items))
    expect(praxis(first, 'foods').length + 63).toBe(source.food_items.length)
    expect(praxis(first, 'meals')).toHaveLength(source.food_meals.filter((meal) => meal.status === 'active').length)
    const program = { id: programs[0].split('/')[1], ...first[programs[0]] }
    expect(todayPlan({ program, stats: first['stats/training'], activeSession: null, today: '2026-10-15' }).day.name).toBe('Legs — Principal')
    // Regime: 5 itens → 5, 12 marcações → 12.
    expect(praxis(first, 'supplements')).toHaveLength(source.nutrition_regimen_items.length)
    const markDays = Object.keys(first).filter((path) => path.startsWith('supplementDays/'))
    expect(markDays).toHaveLength(new Set(source.nutrition_regimen_logs.map((log) => log.date)).size)
    expect(markDays.reduce((sum, path) => sum + Object.keys(first[path].taken).length, 0)).toBe(source.nutrition_regimen_logs.filter((log) => log.taken === 1).length)
    await migrate(['--apply'], EXPORT)
    expect(await dump()).toEqual(first)
  }, 60_000)
})
