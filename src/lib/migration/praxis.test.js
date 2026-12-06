import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { CURATED } from '../catalog/aliases.js'
import { sumTotals } from '../food/totals.js'
import { todayPlan } from '../training/today.js'
import {
  FREE_ID,
  bodyStatsOf,
  clip,
  createExerciseResolver,
  localDate,
  logItem,
  mapFoodLogs,
  mapFoods,
  mapMeals,
  mapProfile,
  mapProgram,
  mapRegimen,
  mapRegimenLogs,
  mapSessions,
  mapWeights,
  mealSlotOf,
  mergeDay,
  mergeSupplementDay,
  parseTime,
  planMigration,
  planUndo,
  regimeOnly,
  rebuildTraining,
  sessionDoc,
  sessionTiming,
  setType,
} from './praxis.js'

const root = resolve(import.meta.dirname, '../../..')
const read = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'))
// Recorte do export da Praxis (linhas reais de exercício; textos e dados pessoais neutros).
const data = read('tests/migration/praxis-mini.json')
const catalog = read('public/catalog/exercises.v1.json').items
const foodCatalog = read('public/catalog/foods.v1.json').items

const UID = 'joao'
const NAME = 'João Victor'
const NOW = Date.parse('2026-10-15T12:00:00Z')
const resolver = () => createExerciseResolver(data.workout_exercises, catalog, CURATED)
const plan = (existing, options = {}) => planMigration(data, { uid: UID, userName: NAME, catalog, curated: CURATED, foodCatalog, existing, now: NOW, ...options })

test('relatório da migração usa o ponteiro do programa e ignora flags active legadas', () => {
  const programs = [{ id: 'p1', name: 'Plano atual', active: false }, { id: 'p2', name: 'Flag antiga', active: true }]
  expect(plan({ programs, activeProgramId: 'p1' }).report.otherActive).toEqual(['Plano atual'])
})
const write = (result, path) => result.writes.find((item) => item.path === path)

// Chaves que firestore.rules aceita em cada documento (sem updatedAt, que o script põe na hora).
const SESSION_KEYS = ['programId', 'programName', 'dayId', 'dayName', 'status', 'startedAt', 'finishedAt', 'durationSec', 'date', 'retro', 'note', 'exercises', 'totals', 'prs', 'muscles', 'previous', 'createdAt']

describe('tempo e texto', () => {
  test('datetime da SQLite (UTC) e ISO viram ms', () => {
    expect(parseTime('2026-07-11 01:58:27')).toBe(Date.parse('2026-07-11T01:58:27Z'))
    expect(parseTime('2026-07-11T01:57:12.109Z')).toBe(Date.parse('2026-07-11T01:57:12.109Z'))
    expect(parseTime(null)).toBeNull()
    expect(parseTime('ontem')).toBeNull()
  })

  test('data local de Fortaleza: 22h53 de sexta continua sexta (em UTC já é sábado)', () => {
    expect(localDate(Date.parse('2026-09-26T01:53:44Z'))).toBe('2026-09-25')
    expect(localDate(Date.parse('2026-09-26T03:00:00Z'))).toBe('2026-09-26')
  })

  test('corta na palavra inteira com reticências, sem passar do limite', () => {
    expect(clip('curto', 140)).toBe('curto')
    const long = 'Âncora do dia: até 5×3–5 subidas completas, mesmo elástico quando comparar desempenho, linha e descida controladas; parar na quebra técnica.'
    const cut = clip(long, 80)
    expect(cut.length).toBeLessThanOrEqual(80)
    expect(cut.endsWith('…')).toBe(true)
    expect(long.startsWith(cut.slice(0, -1))).toBe(true)
    expect(cut).not.toMatch(/[,;\s]…$/)
  })
})

describe('exercícios', () => {
  test('linha da Praxis acha o mesmo item do catálogo (inclusive o próprio que virou duplicata)', () => {
    const { resolve: find } = resolver()
    expect(find('d3e5ae8e-95d2-4adb-aa40-75f9841917df')).toMatchObject({ id: 'dumbbell-lateral-raise', own: false })
    // "Cadeira extensora" própria da Praxis = o item curado do catálogo.
    expect(find('90f72eb7-a1ba-45da-a1fe-5b202f198746')).toMatchObject({ id: 'lever-leg-extension', own: false })
    expect(find('914cccea-a058-43b9-bb52-144e768a7d02').exercise.name).toBe('Front Lever Press')
  })

  test('fora do catálogo vira exercício próprio praxis_<id>, com as chaves que as regras pedem', () => {
    const resolved = resolver()
    const own = resolved.resolve('a50439fb-4a5a-4dc8-a98b-a5a3086de443')
    expect(own.own).toBe(true)
    expect(own.id).toBe('praxis_a50439fb-4a5a-4dc8-a98b-a5a3086de443')
    expect(own.exercise).toMatchObject({ name: 'Treino costas — academia nova (sem detalhe)', group: 'Costas', primary: ['upper-back'], custom: true, nameEn: null })
    expect(Object.keys(own.exercise).sort()).toEqual(
      ['id', 'name', 'nameEn', 'aliases', 'group', 'primary', 'secondary', 'view', 'focus', 'equipment', 'place', 'tracking', 'steps', 'custom'].sort(),
    )
    expect(resolved.own.size).toBe(1)
  })

  test('o recorte não é o export inteiro: o resolvedor avisa que o catálogo não bate', () => {
    expect(resolver().catalogMatches).toBe(false)
  })
})

describe('programa', () => {
  const { program, report } = mapProgram(data, { resolve: resolver().resolve, uid: UID, userName: NAME, now: NOW })

  test('programa ativo vira programs/praxis_<id>, ativo, montado pelo dono, sem vídeo', () => {
    expect(program.id).toBe('praxis_14343269-f65e-4cf1-9e51-eda8eff40431')
    expect(program.doc).toMatchObject({ name: 'Push Pull Legs — Skills híbridas', goal: null, active: true, createdBy: UID, createdByName: NAME, videoUrls: [] })
    expect(program.doc.createdAt).toEqual(new Date('2026-07-11T01:58:27Z'))
  })

  test('dias na ordem de position, itens com snapshot do catálogo, séries, faixa e descanso', () => {
    expect(program.doc.days.map((day) => day.name)).toEqual(['Pull 1 — Principal (front lever)', 'Legs — Principal'])
    const [pull, legs] = program.doc.days
    expect(pull.id).toBe('praxis_de4cdbb8-b058-41d2-9da4-85989f1a1fa9')
    expect(pull.items[1]).toMatchObject({ id: 'praxis_wde-flpress', exerciseId: 'front-lever-press', sets: 5, repMin: 3, repMax: 5, restSec: 180 })
    expect(pull.items[1].ex).toMatchObject({ name: 'Front Lever Press', tracking: 'reps' })
    expect(legs.items[0]).toMatchObject({ exerciseId: 'lever-leg-extension', sets: 2, repMin: 10, repMax: 15, restSec: 75 })
  })

  test('observação: a da Praxis cortada em 140; sem observação, o objetivo do item', () => {
    const [pull] = program.doc.days
    expect(pull.items[0].note).toBe('Preparação curta, sem fadiga.')
    expect(pull.items[1].note.length).toBeLessThanOrEqual(140)
    expect(pull.items[1].note.endsWith('…')).toBe(true)
    expect(pull.items[2].note).toBe('Força')
    expect(report).toMatchObject({ days: 2, items: 7, clippedNotes: 1, dayNotes: 2 })
  })

  test('superset_group vira bi-set; sem meta da Praxis vale o padrão do app para o tipo', () => {
    const [pull, legs] = program.doc.days
    expect(pull.items[3].groupId).toBe('gA')
    expect(pull.items[4].groupId).toBe('gA')
    // Handstand por tempo sem meta de tempo: 30 s; esteira (cardio) sem nada: 1 × 20 min.
    expect(pull.items[4]).toMatchObject({ sets: 3, durationSec: 30, restSec: 120 })
    expect(pull.items[4].repMin).toBeUndefined()
    expect(legs.items[1]).toMatchObject({ exerciseId: 'walking-on-incline-treadmill', sets: 1, durationSec: 1200, restSec: 0 })
  })
})

describe('sessões', () => {
  const { drafts, skipped, report } = mapSessions(data, { resolve: resolver().resolve })
  const byId = (id) => drafts.find((draft) => draft.id === `praxis_${id}`)

  test('concluídas migram; abandonada, em andamento e o teste smoke ficam de fora com o motivo', () => {
    expect(drafts.map((draft) => draft.id).sort()).toEqual(['praxis_s-legs', 'praxis_s-livre', 'praxis_s-pull', 'praxis_s-pull-lancada'])
    expect(Object.fromEntries(skipped.map((item) => [item.id, item.reason]))).toEqual({
      's-abandonada': 'abandonada',
      's-ativa': 'em andamento',
      's-smoke': 'teste (smoke)',
    })
    expect(skipped.find((item) => item.id === 's-abandonada').sets).toBe(2)
    expect(mapSessions(data, { resolve: resolver().resolve, includeSmoke: true }).drafts).toHaveLength(5)
  })

  test('data local pelo começo, programa e dia praxis_, treino livre com ids sintéticos', () => {
    expect(byId('s-pull-lancada')).toMatchObject({ date: '2026-09-25', programId: 'praxis_14343269-f65e-4cf1-9e51-eda8eff40431', dayId: 'praxis_de4cdbb8-b058-41d2-9da4-85989f1a1fa9' })
    expect(byId('s-livre')).toMatchObject({ programId: FREE_ID, dayId: FREE_ID, programName: 'Treino livre', dayName: 'Treino Livre — Costas', date: '2026-09-01' })
  })

  test('duração: lançada de uma vez = registrada depois, sem duração; aberta = até a última série', () => {
    expect(byId('s-pull-lancada')).toMatchObject({ retro: true, durationSec: null })
    expect(byId('s-legs')).toMatchObject({ retro: false, durationSec: 1719 })
    expect(byId('s-pull')).toMatchObject({ retro: false, durationSec: 3000 })
    expect(report.timing).toEqual({ aberta: 1, lancada: 2, normal: 1 })
  })

  test('sessionTiming direto: uma série fechada em segundos é registro depois', () => {
    const at = '2026-09-01T22:27:15.717Z'
    expect(sessionTiming({ started_at: at, completed_at: '2026-09-01T22:27:16.006Z', duration_seconds: 1 }, [Date.parse(at)])).toMatchObject({ kind: 'lancada', durationSec: null })
    expect(sessionTiming({ started_at: at, completed_at: '2026-09-01T23:27:15.717Z', duration_seconds: 3600 }, [Date.parse(at), Date.parse(at) + 600_000])).toMatchObject({ kind: 'normal', durationSec: 3600 })
  })

  test('séries: tipo, valores do tipo de registro, feitas na hora certa; exercício sem série fica pulado', () => {
    const session = byId('s-pull-lancada')
    const [scap, fl, dragon, lateral] = session.exercises
    expect(scap).toMatchObject({ itemId: 'praxis_wde-scap', skipped: true, sets: [] })
    expect(fl.sets.map((set) => [set.type, set.reps])).toEqual([['work', 3], ['failure', 4]])
    expect(fl.sets[0]).toMatchObject({ done: true, doneAt: Date.parse('2026-09-26T01:53:59Z') })
    // Dragon flag é por repetições no catálogo: os 4 kg ficam de fora (e entram no relatório).
    expect(dragon.sets[0]).toEqual({ type: 'work', reps: 6, done: true, doneAt: Date.parse('2026-09-26T01:54:09Z') })
    expect(report.droppedValues).toEqual(['Dragon flag: weightKg 4'])
    expect(lateral.sets.map((set) => [set.type, set.weightKg, set.reps])).toEqual([['warmup', 6, 15], ['work', 12, 10]])
    expect(fl.target).toEqual({ sets: 5, restSec: 180, repMin: 3, repMax: 5 })
  })

  test('set_role e RIR viram o tipo de série do app', () => {
    expect(setType({ set_role: 'warmup', rir: 0 })).toBe('warmup')
    expect(setType({ set_role: 'work', rir: 0 })).toBe('failure')
    expect(setType({ set_role: 'work', rir: 2 })).toBe('work')
    expect(setType({ set_role: null })).toBe('work')
  })

  test('observação da sessão cortada em 280 com reticências', () => {
    expect(byId('s-pull').note.length).toBeLessThanOrEqual(280)
    expect(byId('s-pull').note.endsWith('…')).toBe(true)
    expect(report.clippedNotes).toBe(1)
  })
})

describe('recordes e resumos em ordem cronológica', () => {
  const { drafts } = mapSessions(data, { resolve: resolver().resolve })
  const rebuilt = rebuildTraining({ drafts, today: '2026-10-15' })
  const session = (id) => rebuilt.sessions.find((item) => item.id === `praxis_${id}`)

  test('primeira vez no exercício marca a referência; a sessão seguinte que supera ganha o recorde', () => {
    expect(session('s-pull-lancada').prs).toEqual([])
    const prs = session('s-pull').prs
    expect(prs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ exerciseId: 'front-lever-press', kind: 'reps', value: 5, before: 4 }),
        expect.objectContaining({ exerciseId: 'dumbbell-lateral-raise', kind: 'weight', value: 14, before: 12 }),
      ]),
    )
    expect(session('s-pull').exercises[0].sets[0].pr).toEqual(['reps'])
  })

  test('comparação com a última vez do mesmo dia (treino livre não compara)', () => {
    expect(session('s-pull').previous).toMatchObject({ id: 'praxis_s-pull-lancada', date: '2026-09-25' })
    expect(session('s-pull-lancada').previous).toBeUndefined()
    expect(session('s-livre').previous).toBeUndefined()
  })

  test('totais, músculos e status como o app conclui', () => {
    expect(session('s-legs')).toMatchObject({ status: 'done', totals: { volumeKg: 930, sets: 3, reps: 22, durationSec: 1200 } })
    expect(session('s-legs').muscles).toContain('quadriceps')
  })

  test('exerciseStats e stats/training: última sessão, rotação e calendário', () => {
    expect(rebuilt.exerciseStats['front-lever-press']).toMatchObject({ count: 2, last: { sessionId: 'praxis_s-pull', date: '2026-09-29' } })
    expect(rebuilt.exerciseStats['dumbbell-lateral-raise'].best).toMatchObject({ weightKg: 14, reps: 8 })
    const { training } = rebuilt
    expect(training).toMatchObject({ totalSessions: 4, lastSession: { id: 'praxis_s-pull', dayId: 'praxis_de4cdbb8-b058-41d2-9da4-85989f1a1fa9' } })
    expect(training.calendar).toEqual({ '2026-07': ['30'], '2026-09': ['01', '25', '29'] })
    expect(Object.keys(training.lastByDay).sort()).toEqual([FREE_ID, 'praxis_1db8a2b7-b97b-4b6e-8772-5b8b3710b8bb', 'praxis_de4cdbb8-b058-41d2-9da4-85989f1a1fa9'].sort())
    expect(training.recent.map((item) => item.id)).toEqual(['praxis_s-pull', 'praxis_s-pull-lancada', 'praxis_s-livre', 'praxis_s-legs'])
  })

  test('sessão do app depois da migração entra no resumo e nos recordes de quem vem depois', () => {
    const app = { ...session('s-pull'), id: 'app1', date: '2026-10-14', startedAt: Date.parse('2026-10-14T20:00:00Z') }
    const withApp = rebuildTraining({ existing: [app], drafts, today: '2026-10-15' })
    expect(withApp.training.lastSession.id).toBe('app1')
    expect(withApp.training.totalSessions).toBe(5)
    expect(withApp.exerciseStats['front-lever-press'].count).toBe(3)
  })

  test('documento da sessão com as chaves que as regras aceitam', () => {
    const doc = sessionDoc(session('s-pull-lancada'))
    expect(Object.keys(doc).sort()).toEqual([...SESSION_KEYS].sort())
    expect(doc).toMatchObject({ status: 'done', retro: true, durationSec: null, previous: null, note: 'Pull de sexta: registrado depois.' })
    expect(doc.startedAt).toEqual(new Date('2026-09-26T01:53:44.316Z'))
  })
})

describe('alimentos e dias', () => {
  const foods = mapFoods(data, { foodCatalog, now: NOW })

  test('seed igual ao catálogo do Jota Fit fica ligado a ele; o diferente e os próprios viram foods/praxis_<id>', () => {
    expect(foods.refs.get('seed_banana')).toMatchObject({ source: 'catalogo', food: { id: 'seed_banana' } })
    expect(foods.foods.map((food) => food.id).sort()).toEqual(['praxis_f-arroz', 'praxis_f-guarana', 'praxis_f-macaxeira', 'praxis_f-nutella', 'praxis_f-whey', 'praxis_seed_cafe'].sort())
    expect(foods.report).toMatchObject({ source: 8, own: 6, linked: 2, withBarcode: 1 })
  })

  test('alimento próprio como o app grava, com código de barras e porção no limite de 40', () => {
    const doc = (id) => foods.foods.find((food) => food.id === `praxis_${id}`).doc
    expect(doc('f-nutella')).toMatchObject({ source: 'off', barcode: '3017620422003', servingGrams: 100, kcal: 539 })
    expect(doc('f-whey')).toMatchObject({ name: 'Whey Max Titanium', brand: 'Max Titanium', servingLabel: '1 dose (30 g)', favorite: true, source: 'proprio' })
    expect(doc('f-guarana').servingLabel).toBe('1 copo médio ~400 ml')
    expect(Object.keys(doc('f-arroz')).sort()).toEqual(
      ['name', 'brand', 'servingLabel', 'servingGrams', 'kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG', 'barcode', 'favorite', 'source', 'createdAt'].sort(),
    )
  })

  test('registro vira item do dia: nome e marca separados, refeição do app, base por porção', () => {
    const log = data.food_logs.find((item) => item.id === 'l-1')
    const { item } = logItem(log, { refs: foods.refs, createdAt: 1 })
    expect(item).toMatchObject({ id: 'praxis_l-1', slot: 'cafe', foodId: 'praxis_f-whey', name: 'Whey Max Titanium', brand: 'Max Titanium', source: 'proprio', kcal: 120, proteinG: 24 })
    expect(item.per).toMatchObject({ label: '1 dose (30 g)', grams: 30, kcal: 120 })
    expect(item.qty).toEqual({ servings: 1, grams: 30 })
  })

  test('porção errada com o peso certo (bug da Praxis): vale o peso, e os macros batem com o registrado', () => {
    const log = data.food_logs.find((item) => item.id === 'l-4')
    const result = logItem(log, { refs: foods.refs, createdAt: 1 })
    expect(result.item.qty).toEqual({ servings: 1.7, grams: 170 })
    expect(result.item).toMatchObject({ kcal: 221, carbsG: 47.6 })
    expect(result).toMatchObject({ servingsFromGrams: true, differs: false })
  })

  test('macros diferentes da base: fica o que foi registrado na Praxis', () => {
    const log = { ...data.food_logs.find((item) => item.id === 'l-3'), kcal: 150 }
    const result = logItem(log, { refs: foods.refs, createdAt: 1 })
    expect(result.differs).toBe(true)
    expect(result.item.kcal).toBe(150)
  })

  test('um dia por data, itens em ordem com createdAt único, lanche da manhã e da tarde = Lanche', () => {
    const { days, report } = mapFoodLogs(data, { refs: foods.refs })
    expect([...days.keys()]).toEqual(['2026-07-09', '2026-07-20'])
    const first = days.get('2026-07-09')
    expect(first.map((item) => item.id)).toEqual(['praxis_l-1', 'praxis_l-2', 'praxis_l-3', 'praxis_l-4', 'praxis_l-5'])
    expect(new Set(first.map((item) => item.createdAt)).size).toBe(5)
    expect(first.map((item) => item.slot)).toEqual(['cafe', 'cafe', 'lanche', 'almoco', 'lanche'])
    const second = days.get('2026-07-20')
    expect(second.find((item) => item.id === 'praxis_l-6')).toMatchObject({ source: 'refeicao', slot: 'almoco' })
    expect(report).toMatchObject({ source: 9, items: 9, days: 2, servingsFromGrams: 1, notes: 1, invalidDate: 0 })
  })

  test('registro com data fora do formato fica de fora (vira o id do dia)', () => {
    const broken = { ...data, food_logs: [...data.food_logs, { ...data.food_logs[0], id: 'l-x', date: '09/07/2026' }] }
    const { days, report } = mapFoodLogs(broken, { refs: foods.refs })
    expect([...days.keys()]).toEqual(['2026-07-09', '2026-07-20'])
    expect(report).toMatchObject({ items: 9, invalidDate: 1 })
  })

  test('dia gravado: itens do app intactos, os da Praxis no lugar, totais = soma', () => {
    const { days } = mapFoodLogs(data, { refs: foods.refs })
    const appItem = { id: 'it1', slot: 'jantar', foodId: null, name: 'Sopa', brand: null, qty: { servings: 1 }, per: { label: '1 prato', grams: null, kcal: 200, proteinG: 10, carbsG: 20, fatG: 5, fiberG: 2 }, kcal: 200, proteinG: 10, carbsG: 20, fatG: 5, fiberG: 2, source: 'proprio', createdAt: 5 }
    const stale = { ...days.get('2026-07-09')[0], id: 'praxis_velho' }
    const existing = { items: [appItem, stale], waterMl: 750, totals: { kcal: 1 }, goalSnapshot: { kcal: 2400, proteinG: 150, carbsG: 280, fatG: 70, fiberG: 30, waterMl: 2500 } }
    const day = mergeDay(existing, '2026-07-09', days.get('2026-07-09'))
    expect(day.items[0]).toBe(appItem)
    expect(day.items.some((item) => item.id === 'praxis_velho')).toBe(false)
    expect(day.items).toHaveLength(6)
    expect(day.totals).toEqual(sumTotals(day.items))
    expect(day).toMatchObject({ date: '2026-07-09', waterMl: 750, goalSnapshot: existing.goalSnapshot })
    expect(mergeDay(null, '2026-07-20', days.get('2026-07-20'))).not.toHaveProperty('goalSnapshot')
  })
})

describe('refeições, meta e peso', () => {
  const foods = mapFoods(data, { foodCatalog, now: NOW })

  test('refeição salva ativa como o app salva; arquivada (apagada na Praxis) fica de fora', () => {
    const { meals, report } = mapMeals(data, { refs: foods.refs, now: NOW })
    expect(meals.map((meal) => meal.id)).toEqual(['praxis_m-almoco', 'praxis_m-pre'])
    const lunch = meals[0].doc
    expect(lunch).toMatchObject({ name: 'Almoço cutting', slot: 'almoco' })
    expect(lunch.items.map((item) => [item.name, item.qty.servings, item.kcal])).toEqual([['Arroz branco cozido', 1.8, 234], ['Banana prata', 1, 98]])
    expect(lunch.totals).toEqual(sumTotals(lunch.items))
    expect(meals[1].doc.slot).toBe('lanche')
    expect(report.skipped).toEqual([{ id: 'm-arquivada', name: 'Pós-treino líquido', reason: 'arquivada' }])
  })

  test('refeição padrão: pelo nome, senão onde mais foi lançada, senão Extra', () => {
    expect(mealSlotOf({ id: 'x', name: 'Café pós-treino em jejum' })).toBe('cafe')
    expect(mealSlotOf({ id: 'x', name: 'Jantar pós-treino' })).toBe('jantar')
    expect(mealSlotOf({ id: 'x', name: 'Marmita' }, [{ meal_id: 'x', meal_slot: 'dinner' }, { meal_id: 'x', meal_slot: 'dinner' }, { meal_id: 'x', meal_slot: 'lunch' }])).toBe('jantar')
    expect(mealSlotOf({ id: 'x', name: 'Marmita' })).toBe('extra')
  })

  test('meta: vocabulário do app, assinada pelo dono, sem meta de água inventada', () => {
    const { profile } = mapProfile(data.nutrition_profile[0], { uid: UID, userName: NAME })
    expect(profile).toEqual({
      sex: 'masculino',
      birthYear: 1990,
      heightCm: 175,
      activity: 'moderado',
      goal: 'perder',
      targetKcal: 2400,
      targetProteinG: 170,
      targetCarbsG: 286,
      targetFatG: 64,
      targetFiberG: 30,
      targetWaterMl: 0,
      targetWeightKg: null,
      setBy: UID,
      setByName: NAME,
    })
    expect(mapProfile({ ...data.nutrition_profile[0], target_kcal: 200 }, { uid: UID, userName: NAME }).problem).toMatch(/calorias/)
  })

  test('peso por dia e stats/body como o app calcula', () => {
    const { weights } = mapWeights(data)
    expect(weights).toEqual([{ date: '2026-07-09', weightKg: 80, note: null }])
    const body = bodyStatsOf([...weights, { date: '2026-10-14', weightKg: 79.2 }])
    expect(body).toMatchObject({ first: { date: '2026-07-09', weightKg: 80 }, last: { date: '2026-10-14', weightKg: 79.2 } })
  })
})

describe('plano (dry-run e apply)', () => {
  test('o que vai para cada coleção, e o mesmo plano duas vezes (ids determinísticos)', () => {
    const first = plan({})
    const count = (prefix) => first.writes.filter((item) => item.path.startsWith(prefix)).length
    expect(count('programs/')).toBe(1)
    expect(count('sessions/')).toBe(4)
    expect(count('exercises/')).toBe(1)
    expect(count('foods/')).toBe(6)
    expect(count('meals/')).toBe(2)
    expect(count('foodDays/')).toBe(2)
    expect(count('weights/')).toBe(1)
    // Regime (fase 10): 3 itens (o arquivado fica de fora) e as marcações em 2 dias, com o resumo.
    expect(count('supplements/')).toBe(3)
    expect(count('supplementDays/')).toBe(2)
    expect(write(first, 'stats/supplements').mode).toBe('guarded')
    expect(Object.keys(write(first, 'stats/supplements').data.items).sort()).toEqual(['praxis_regimen_cha', 'praxis_regimen_creatina', 'praxis_regimen_remedio'])
    expect(first.report.supplements).toMatchObject({ source: 4, migrated: 3, medications: 1, asNeeded: 1, paused: 1 })
    expect(first.report.marks).toMatchObject({ source: 6, marks: 4, days: 2, notTaken: 1, missingItem: 1 })
    expect(write(first, 'nutrition/profile').data.setByName).toBe(NAME)
    expect(write(first, 'stats/training').mode).toBe('guarded')
    expect(write(first, 'stats/body').data.last).toEqual({ date: '2026-07-09', weightKg: 80 })
    // Relatórios e aderência da dieta (fase 5) saem junto, das mesmas sessões e dias.
    expect(write(first, 'stats/reports')).toMatchObject({ mode: 'guarded', data: { total: { sessions: 4 } } })
    expect(Object.keys(write(first, 'stats/nutrition').data.days).sort()).toEqual(['2026-07-09', '2026-07-20'])
    expect(first.report.nutritionDays).toBe(2)
    expect(JSON.stringify(plan({}).writes)).toBe(JSON.stringify(first.writes))
    expect(first.report.sessions).toMatchObject({ source: 7, migrated: 4, program: 3, free: 1, sourceSets: 17, sets: 13, prs: 5 })
  })

  test('documento praxis_* é regravado; documento do app só com guarda (gravado se ninguém mexeu)', () => {
    const { writes } = plan({})
    for (const item of writes) {
      const own = /^(programs|sessions|exercises|foods|meals|supplements)\//.test(item.path)
      expect(item.mode).toBe(own ? 'set' : 'guarded')
      if (own) expect(item.path.split('/')[1].startsWith('praxis_')).toBe(true)
    }
  })

  test('Hoje depois da migração: o dia seguinte ao último treino', () => {
    const { writes } = plan({})
    const program = { id: 'praxis_14343269-f65e-4cf1-9e51-eda8eff40431', ...write({ writes }, 'programs/praxis_14343269-f65e-4cf1-9e51-eda8eff40431').data }
    const stats = write({ writes }, 'stats/training').data
    const today = todayPlan({ program, stats, activeSession: null, today: '2026-10-15' })
    expect(today.day.name).toBe('Legs — Principal')
  })

  test('dados do app no destino: dia, meta e peso ficam; sessões do app entram nos resumos', () => {
    const appItem = { id: 'it1', slot: 'jantar', foodId: null, name: 'Sopa', brand: null, qty: { servings: 1 }, per: { label: '1 prato', grams: null, kcal: 200, proteinG: 10, carbsG: 20, fatG: 5, fiberG: 2 }, kcal: 200, proteinG: 10, carbsG: 20, fatG: 5, fiberG: 2, source: 'proprio', createdAt: 5 }
    const appSession = { ...sessionDoc(rebuildTraining({ drafts: mapSessions(data, { resolve: resolver().resolve }).drafts, today: '2026-10-15' }).sessions[0]), id: 'app1', date: '2026-10-14', startedAt: Date.parse('2026-10-14T20:00:00Z') }
    const existing = {
      days: { '2026-07-09': { date: '2026-07-09', items: [appItem], waterMl: 500, totals: sumTotals([appItem]) } },
      profile: { goal: 'manter', targetKcal: 2000 },
      weights: [{ date: '2026-07-09', weightKg: 81.5, note: null }],
      sessions: [appSession],
    }
    const result = plan(existing)
    const day = write(result, 'foodDays/2026-07-09').data
    expect(day.items[0]).toEqual(appItem)
    expect(day.waterMl).toBe(500)
    expect(write(result, 'nutrition/profile')).toBeUndefined()
    expect(result.report.profile.status).toBe('mantido o do app')
    expect(write(result, 'weights/2026-07-09')).toBeUndefined()
    expect(write(result, 'stats/body').data.last).toEqual({ date: '2026-07-09', weightKg: 81.5 })
    expect(write(result, 'stats/training').data).toMatchObject({ totalSessions: 5, lastSession: { id: 'app1' } })
    expect(plan(existing, { replaceProfile: true }).report.profile.status).toBe('substituído')
  })

  test('rodada anterior: praxis_* que saiu do export é apagado; o resumo dele é refeito', () => {
    const existing = {
      ids: { sessions: ['praxis_s-smoke', 'praxis_s-pull', 'app9'], foods: ['praxis_velho', 'bc-7891000100103'] },
      sessions: [{ ...sessionDoc(rebuildTraining({ drafts: mapSessions(data, { resolve: resolver().resolve, includeSmoke: true }).drafts, today: '2026-10-15' }).sessions.find((item) => item.id === 'praxis_s-smoke')), id: 'praxis_s-smoke', startedAt: 0 }],
      exerciseStatsIds: ['praxis_9d7cdf04-91e9-495e-8859-801f771fe819'],
    }
    const result = plan(existing)
    const deletes = result.writes.filter((item) => item.mode === 'delete').map((item) => item.path)
    expect(deletes).toEqual(['sessions/praxis_s-smoke', 'foods/praxis_velho'])
    expect(write(result, 'exerciseStats/praxis_9d7cdf04-91e9-495e-8859-801f771fe819')).toMatchObject({ mode: 'guarded', data: null })
    expect(result.report.stale).toBe(2)
  })
})

describe('suplementos e remédios (fase 10)', () => {
  const regimen = () => mapRegimen(data, { now: NOW })
  // Chaves que firestore.rules aceita num item (sem updatedAt, que o script põe na hora).
  const SUPPLEMENT_KEYS = ['active', 'createdAt', 'dose', 'kind', 'moment', 'name', 'note', 'order', 'schedule']

  test('itens do regime viram supplements/praxis_<id> no vocabulário do app; arquivado fica de fora', () => {
    const { items, skipped, report } = regimen()
    expect(items.map((item) => item.id)).toEqual(['praxis_regimen_creatina', 'praxis_regimen_remedio', 'praxis_regimen_cha'])
    const [creatina, remedio, cha] = items.map((item) => item.doc)
    expect(creatina).toEqual({ kind: 'suplemento', name: 'Creatina', dose: '5 g', moment: 'manha', schedule: { type: 'diario' }, note: null, active: true, order: 0, createdAt: new Date('2026-08-13T16:47:34Z') })
    expect(remedio).toMatchObject({ kind: 'medicamento', dose: 'dose do médico', moment: 'noite', schedule: { type: 'diario' }, note: 'Não pular sem falar com o médico.', order: 1 })
    expect(cha).toMatchObject({ kind: 'suplemento', dose: '', moment: 'tarde', schedule: { type: 'quando_precisar' }, active: false, order: 2 })
    for (const item of items) expect(Object.keys(item.doc).sort()).toEqual(SUPPLEMENT_KEYS)
    expect(skipped).toEqual([{ id: 'regimen_antigo', name: 'Termogênico', reason: 'arquivado' }])
    expect(report).toMatchObject({ source: 4, migrated: 3, unknownMoment: 0, unknownFrequency: 0, clipped: 0 })
  })

  test('vocabulário que o app não conhece não inventa previsão; texto longo é cortado; sem nome fica de fora', () => {
    const rows = {
      nutrition_regimen_items: [
        { id: 'x1', kind: 'vitamin', name: 'Vitamina D', dose_label: 'x'.repeat(70), timing: 'brunch', frequency: 'weekly', notes: '', sort_order: null, status: 'active', created_at: null },
        { id: 'x2', kind: 'supplement', name: '   ', dose_label: '', timing: 'morning', frequency: 'daily', notes: '', sort_order: 1, status: 'active', created_at: null },
      ],
    }
    const { items, skipped, report } = mapRegimen(rows, { now: NOW })
    expect(items[0].doc).toMatchObject({ kind: 'suplemento', moment: 'livre', schedule: { type: 'quando_precisar' }, order: 0, createdAt: new Date(NOW) })
    expect(items[0].doc.dose.length).toBeLessThanOrEqual(60)
    expect(items[0].doc.dose.endsWith('…')).toBe(true)
    expect(skipped).toEqual([{ id: 'x2', name: '   ', reason: 'sem nome' }])
    expect(report).toMatchObject({ unknownMoment: 1, unknownFrequency: 1, clipped: 1, migrated: 1 })
  })

  test('marcações (taken = 1) por dia, com o horário; "não tomou", item de fora e repetida ficam de fora', () => {
    const { days, report } = mapRegimenLogs(data, { ids: regimen().ids })
    expect([...days.keys()]).toEqual(['2026-08-21', '2026-08-22'])
    expect(days.get('2026-08-21')).toEqual({
      praxis_regimen_creatina: { at: Date.parse('2026-08-21T22:14:36Z') },
      praxis_regimen_remedio: { at: Date.parse('2026-08-21T23:05:00Z') },
    })
    expect(days.get('2026-08-22')).toEqual({
      praxis_regimen_remedio: { at: Date.parse('2026-08-22T22:40:00Z') },
      praxis_regimen_cha: { at: Date.parse('2026-08-22T23:50:00Z'), note: 'noite difícil' },
    })
    expect(report).toMatchObject({ source: 6, marks: 4, notTaken: 1, missingItem: 1, invalidDate: 0, repeated: 0, days: 2 })
    const twice = {
      nutrition_regimen_logs: [
        { id: 'b', item_id: 'regimen_creatina', date: '2026-08-21', taken: 1, created_at: '2026-08-21 23:00:00' },
        { id: 'a', item_id: 'regimen_creatina', date: '2026-08-21', taken: 1, created_at: '2026-08-21 09:00:00' },
        { id: 'c', item_id: 'regimen_creatina', date: '21/08/2026', taken: 1, created_at: null },
        { id: 'd', item_id: 'regimen_creatina', date: '2026-08-23', taken: 1, created_at: null },
      ],
    }
    const result = mapRegimenLogs(twice, { ids: regimen().ids })
    expect(result.days.get('2026-08-21')).toEqual({ praxis_regimen_creatina: { at: Date.parse('2026-08-21T09:00:00Z') } })
    // Sem horário: meio-dia em Fortaleza.
    expect(result.days.get('2026-08-23')).toEqual({ praxis_regimen_creatina: { at: Date.parse('2026-08-23T15:00:00Z') } })
    expect(result.report).toMatchObject({ marks: 2, repeated: 1, invalidDate: 1 })
  })

  test('dia gravado: marcações do app intactas, as da Praxis no lugar das de antes', () => {
    const before = { date: '2026-08-21', taken: { 's-app': { at: 5 }, praxis_regimen_velho: { at: 1 }, lixo: true } }
    expect(mergeSupplementDay(before, '2026-08-21', { praxis_regimen_creatina: { at: 2 } })).toEqual({
      date: '2026-08-21',
      taken: { 's-app': { at: 5 }, praxis_regimen_creatina: { at: 2 } },
    })
    expect(mergeSupplementDay(undefined, '2026-08-22', {})).toEqual({ date: '2026-08-22', taken: {} })
  })

  test('app no destino: a marcação do app no mesmo dia fica; o resumo traz os itens do app e não ressuscita item apagado', () => {
    const existing = {
      ids: { supplements: ['s-app'] },
      supplementDays: {
        '2026-08-21': { date: '2026-08-21', taken: { 's-app': { at: 9 } } },
        '2026-10-14': { date: '2026-10-14', taken: { 's-app': { at: 10 }, 's-apagado': { at: 11 } } },
      },
      hasSupplementStats: true,
    }
    const result = plan(existing)
    expect(Object.keys(write(result, 'supplementDays/2026-08-21').data.taken).sort()).toEqual(['praxis_regimen_creatina', 'praxis_regimen_remedio', 's-app'])
    expect(write(result, 'supplementDays/2026-10-14')).toBeUndefined()
    const items = write(result, 'stats/supplements').data.items
    expect(items['s-app']).toEqual({ monthDays: { '2026-08': ['21'], '2026-10': ['14'] } })
    expect(items['s-apagado']).toBeUndefined()
    expect(result.report.marks.daysMerged).toBe(1)
  })

  test('só o regime (--only regime): itens, marcações e o resumo deles; nada de treino, comida, peso ou meta', () => {
    const paths = regimeOnly(plan({ ids: { supplements: ['praxis_regimen_velho'] } }).writes).map((item) => item.path)
    expect(paths).toEqual([
      'supplements/praxis_regimen_creatina',
      'supplements/praxis_regimen_remedio',
      'supplements/praxis_regimen_cha',
      'supplementDays/2026-08-21',
      'supplementDays/2026-08-22',
      'stats/supplements',
      'supplements/praxis_regimen_velho',
    ])
    expect(regimeOnly(plan({}).writes).every((item) => /^(supplements|supplementDays)\/|^stats\/supplements$/.test(item.path))).toBe(true)
  })

  test('rodada anterior: item praxis_* que saiu do export é apagado e as marcações dele saem dos dias', () => {
    const existing = {
      ids: { supplements: ['praxis_regimen_velho', 'praxis_regimen_creatina', 's-app'] },
      supplementDays: {
        '2026-08-30': { date: '2026-08-30', taken: { praxis_regimen_velho: { at: 1 } } },
        '2026-08-31': { date: '2026-08-31', taken: { praxis_regimen_velho: { at: 2 }, 's-app': { at: 3 } } },
      },
    }
    const result = plan(existing)
    expect(result.writes.filter((item) => item.mode === 'delete').map((item) => item.path)).toEqual(['supplements/praxis_regimen_velho'])
    expect(write(result, 'supplementDays/2026-08-30')).toMatchObject({ mode: 'guarded', data: null })
    expect(write(result, 'supplementDays/2026-08-31').data.taken).toEqual({ 's-app': { at: 3 } })
    expect(write(result, 'stats/supplements').data.items.praxis_regimen_velho).toBeUndefined()
    expect(result.report.stale).toBe(1)
  })
})

describe('undo', () => {
  test('apaga só praxis_*, tira os itens praxis_* dos dias e refaz os resumos com o que sobrou', () => {
    const migrated = plan({})
    const docs = Object.fromEntries(migrated.writes.map((item) => [item.path, item.data]))
    const appItem = { id: 'it1', kcal: 200, proteinG: 10, carbsG: 20, fatG: 5, fiberG: 2, createdAt: 5 }
    const sessions = Object.entries(docs)
      .filter(([path]) => path.startsWith('sessions/'))
      .map(([path, doc]) => ({ ...doc, id: path.split('/')[1], startedAt: doc.startedAt.getTime() }))
    const appSession = { ...sessions[0], id: 'app1', date: '2026-10-14' }
    const existing = {
      ids: { programs: ['praxis_14343269-f65e-4cf1-9e51-eda8eff40431', 'p1'], sessions: [...sessions.map((item) => item.id), 'app1'], foods: ['praxis_f-whey', 'f9'] },
      sessions: [...sessions, appSession],
      days: {
        '2026-07-09': { ...docs['foodDays/2026-07-09'], items: [...docs['foodDays/2026-07-09'].items, appItem] },
        '2026-07-20': docs['foodDays/2026-07-20'],
      },
      exerciseStatsIds: ['lever-leg-extension', 'front-lever-press'],
      weights: [{ date: '2026-07-09', weightKg: 80 }],
      profile: docs['nutrition/profile'],
      hasTrainingStats: true,
    }
    const { writes, report } = planUndo({ existing, now: NOW })
    const deletes = writes.filter((item) => item.mode === 'delete').map((item) => item.path)
    expect(deletes.every((path) => path.split('/')[1].startsWith('praxis_'))).toBe(true)
    expect(deletes).toContain('programs/praxis_14343269-f65e-4cf1-9e51-eda8eff40431')
    expect(deletes).not.toContain('programs/p1')
    const day = writes.find((item) => item.path === 'foodDays/2026-07-09').data
    expect(day.items).toEqual([appItem])
    expect(day.totals).toEqual(sumTotals([appItem]))
    expect(writes.find((item) => item.path === 'foodDays/2026-07-20')).toMatchObject({ mode: 'guarded', data: null })
    // Sobrou só a sessão do app: o resumo de cada exercício dela fica, o do que era só da Praxis sai.
    expect(writes.find((item) => item.path === 'exerciseStats/lever-leg-extension')).toMatchObject({ data: expect.objectContaining({ count: 1 }) })
    expect(writes.find((item) => item.path === 'stats/training').data).toMatchObject({ totalSessions: 1, lastSession: { id: 'app1' } })
    // Relatórios só com a sessão do app; dieta só com o item do app que ficou no dia 9.
    expect(writes.find((item) => item.path === 'stats/reports').data.total.sessions).toBe(1)
    expect(writes.find((item) => item.path === 'stats/nutrition').data.days).toEqual({ '2026-07-09': expect.objectContaining({ kcal: 200 }) })
    expect(writes.some((item) => item.path.startsWith('weights/') || item.path.startsWith('nutrition/'))).toBe(false)
    expect(report).toMatchObject({ daysChanged: 1, daysRemoved: 1, itemsRemoved: 9, remainingSessions: 1, keptWeights: 1, keptProfile: true })
  })

  test('regime: apaga os itens praxis_*, tira as marcações deles dos dias e refaz o resumo com o que é do app', () => {
    const migrated = plan({})
    const docs = Object.fromEntries(migrated.writes.map((item) => [item.path, item.data]))
    const existing = {
      ids: { supplements: ['praxis_regimen_creatina', 'praxis_regimen_remedio', 'praxis_regimen_cha', 's-app'] },
      supplementDays: {
        '2026-08-21': { ...docs['supplementDays/2026-08-21'], taken: { ...docs['supplementDays/2026-08-21'].taken, 's-app': { at: 7 } } },
        '2026-08-22': docs['supplementDays/2026-08-22'],
      },
      hasSupplementStats: true,
    }
    const { writes, report } = planUndo({ existing, now: NOW })
    const deletes = writes.filter((item) => item.mode === 'delete').map((item) => item.path)
    expect(deletes).toEqual(['supplements/praxis_regimen_creatina', 'supplements/praxis_regimen_remedio', 'supplements/praxis_regimen_cha'])
    expect(writes.find((item) => item.path === 'supplementDays/2026-08-21').data).toEqual({ date: '2026-08-21', taken: { 's-app': { at: 7 } } })
    expect(writes.find((item) => item.path === 'supplementDays/2026-08-22')).toMatchObject({ mode: 'guarded', data: null })
    expect(writes.find((item) => item.path === 'stats/supplements').data).toEqual({ items: { 's-app': { monthDays: { '2026-08': ['21'] } } } })
    expect(report).toMatchObject({ marksRemoved: 4, markDaysRemoved: 1 })
    expect(report.counts.supplements).toBe(3)
  })
})
