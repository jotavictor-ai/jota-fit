import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import catalog from '../../public/catalog/skills.v1.json'
import { indexCatalog } from '../../src/lib/skills/catalog.js'
import { addAttempt, confirmTechnique, isAchieved, sanitizeEntry, skillState, trainingAttempts } from '../../src/lib/skills/model.js'
import { commitSkill, commitValidation } from '../../src/lib/skills/store.js'
import { ANA, BETO, JOAO, PAULA, TODAY, aluno, createEnv, personal, seed, skillAttempt, skillEntry, skillProgressData } from './setup.js'
import { seedSkillTraining } from './skills-seed.js'

let env
let db
vi.mock('@/lib/firebase', () => ({ get db() { return db } }))
const tree = indexCatalog(catalog)
const clean = tree.byId.get('muscle-up-limpo')
const summary = { xp: 0, level: 1 }
const options = { testNow: true, today: TODAY }
const coach = { uid: JOAO, name: JOAO }
const read = async () => (await getDoc(doc(db, 'users', ANA, 'skills', 'progress'))).data()
const save = (skill, entry) => commitSkill(ANA, skill.id, { entry: sanitizeEntry(skill, entry), summary })
const write = (id, entry) => setDoc(doc(db, 'users', ANA, 'skills', 'progress'), skillProgressData({ skills: { [id]: entry }, lastSkill: id }))
const attempt = (extra) => skillAttempt({ value: 3, sets: 1, ...extra })
const pending = () => addAttempt(clean, null, attempt(), options)

beforeAll(async () => { env = await createEnv() })
beforeEach(async () => {
  await env.clearFirestore()
  await seed(env)
  db = aluno(env, ANA)
})
afterAll(async () => { await env?.cleanup() })

describe('critério v2 em demo-jotafit', () => {
  test('séries do seed chegam separadas ao detalhe e só a faixa elegível conta na gravação', async () => {
    await env.withSecurityRulesDisabled((ctx) => seedSkillTraining(ctx.firestore(), ANA))
    const treino = (await getDoc(doc(db, 'users', ANA, 'sessions', 'pull-j2'))).data()
    for (const [i, id] of ['barra-explosiva', 'muscle-up', 'hspu-straddle'].entries()) {
      const skill = tree.byId.get(id)
      const exercise = treino.exercises[i]
      const stats = (await getDoc(doc(db, 'users', ANA, 'exerciseStats', exercise.exerciseId))).data()
      const rows = trainingAttempts(skill, stats.last)
      expect(rows).toEqual(trainingAttempts(skill, stats.history[0]))
      expect(rows).toEqual(trainingAttempts(skill, { sets: exercise.sets, date: treino.date }))
      const entry = addAttempt(skill, null, rows[0], options)
      await assertSucceeds(save(skill, entry))
      const stored = (await read()).skills[id]
      expect(stored.attempts[0].assist).toEqual(exercise.sets[0].assist)
      expect(isAchieved(stored)).toBe(false)
      expect(stored.best).toBeNull()
    }
  })

  test('Testar agora abre o próximo degrau e o documento contém só a skill testada', async () => {
    const skill = tree.byId.get('straddle-back-lever')
    await assertSucceeds(save(skill, addAttempt(skill, null, attempt({ value: 10 }), options)))
    const progress = await read()
    expect(Object.keys(progress.skills)).toEqual([skill.id])
    expect(skillState(skill, progress, { coachSince: TODAY })).toBe('aguardando')
    expect(skillState(tree.byId.get('back-lever'), progress)).toBe('disponivel')
  })

  test('aceita 20 tentativas assistidas e substitui a melhor marca sem herdar o elástico anterior', async () => {
    const skill = tree.byId.get('transicao-pendulo')
    const rows = Array.from({ length: 20 }, (_, i) => attempt({ value: i + 1, sets: 3, assist: ['strong', 'medium', 'thin'], note: 'Treino de teste.' }))
    let entry = null
    for (const row of rows) {
      entry = addAttempt(skill, entry, row)
      await assertSucceeds(save(skill, entry))
    }
    expect((await read()).skills[skill.id].attempts).toHaveLength(20)
    expect((await read()).skills[skill.id].best.assist).toEqual(['strong', 'medium', 'thin'])
    await assertSucceeds(save(skill, addAttempt(skill, entry, attempt({ value: 21, sets: 3 }))))
    expect((await read()).skills[skill.id].best).not.toHaveProperty('assist')
  })

  test('recusa faixa desconhecida, repetida, lista vazia, tipo e quantidade inválidos na tentativa e na marca', async () => {
    for (const assist of ['thin', [], [null], ['pesado'], ['thin', 'thin'], ['thin', 'medium', 'strong', 'xstrong']]) {
      await assertFails(write('barra-explosiva-elastico', skillEntry({ attempts: [attempt({ assist })] })))
      await assertFails(write('barra-explosiva-elastico', skillEntry({ best: { ...attempt({ assist }), unit: 'reps' } })))
    }
    await assertFails(write('hspu-straddle-elastico-medio', skillEntry({ best: { ...attempt({ assist: ['thin'] }), unit: 'reps' } })))
    await assertFails(write('barra-explosiva', skillEntry({ best: { ...attempt({ assist: ['medium'] }), unit: 'reps' } })))
  })

  test('recusa item inválido no meio do histórico e no vigésimo registro', async () => {
    const history = Array.from({ length: 20 }, (_, i) => attempt({ note: String(i) }))
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users', ANA, 'skills', 'progress'),
      skillProgressData({ lastSkill: clean.id, skills: { [clean.id]: skillEntry({ attempts: history }) } })))
    for (const [index, bad] of [[9, { checked: ['0'] }], [19, { assist: ['corda'] }], [4, { note: 'x'.repeat(141) }]]) {
      const attempts = history.map((row, i) => i === index ? { ...row, ...bad } : row)
      await assertFails(write(clean.id, skillEntry({ attempts })))
    }
    await assertSucceeds(write(clean.id, skillEntry({ attempts: history.map((row, i) => i === 9 ? { ...row, checked: [0] } : row) })))
  })

  test('aceita técnica parcial e completa nos dois campos; recusa índices, tipos e duplicatas', async () => {
    const first = pending()
    await assertSucceeds(save(clean, first))
    const partial = confirmTechnique(clean, first, first.best, [0], TODAY)
    await assertSucceeds(save(clean, partial))
    const complete = confirmTechnique(clean, partial, partial.best, [0, 1], TODAY)
    await assertSucceeds(save(clean, complete))
    expect((await read()).skills[clean.id]).toEqual(sanitizeEntry(clean, complete))
    for (const checked of [true, ['0'], [0, 0], [2], [-1], [0, 1, 2, 3, 4, 5, 6]]) {
      await assertFails(write(clean.id, { ...first, best: { ...first.best, checked } }))
      await assertFails(write(clean.id, { ...first, attempts: [attempt({ checked })] }))
    }
    await assertFails(write('muscle-up', skillEntry({ attempts: [attempt({ checked: [0] })] })))
  })

  test('recusa pendência sem marca elegível, conquista só pela contagem e validação pelo dono', async () => {
    const entry = pending()
    const { achievedAt, ...withoutDate } = entry
    expect(achievedAt).toBe(TODAY)
    for (const bad of [withoutDate, { ...entry, best: null }, { ...entry, best: { ...entry.best, value: 2 } },
      { ...entry, best: { ...entry.best, assist: ['thin'] } }, { ...entry, status: 'conquistada' },
      { ...entry, validatedBy: { ...coach, at: serverTimestamp() } }]) {
      await assertFails(write(clean.id, bad))
    }
    await assertFails(write('muscle-up', entry))
    for (const id of ['barra-explosiva', 'muscle-up', 'hspu-straddle']) {
      await assertFails(write(id, { ...entry, status: 'conquistada', best: null, attempts: [attempt({ assist: ['thin'] })] }))
    }
  })

  test('personal ativo confirma e desfaz só validatedBy; outro aluno e personal sem vínculo são recusados', async () => {
    const entry = pending()
    const technique = { ...entry.best, checked: [0, 1] }
    await assertSucceeds(save(clean, entry))
    for (const other of [aluno(env, BETO), personal(env, PAULA)]) {
      db = other
      await assertFails(save(clean, entry))
      await assertFails(commitValidation(ANA, clean.id, { uid: PAULA, name: PAULA }, technique))
    }
    db = personal(env, JOAO)
    await assertFails(save(clean, confirmTechnique(clean, entry, entry.best, [0, 1], TODAY)))
    await assertSucceeds(commitValidation(ANA, clean.id, coach, technique))
    const validated = (await read()).skills[clean.id]
    expect(validated).toMatchObject({ ...entry, validatedBy: { ...coach, technique } })
    expect(isAchieved(validated)).toBe(true)
    db = aluno(env, ANA)
    await assertFails(commitValidation(ANA, clean.id, null))
    db = personal(env, JOAO)
    await assertSucceeds(commitValidation(ANA, clean.id, null))
    expect((await read()).skills[clean.id]).toEqual(entry)
  })

  test('validação técnica recusa item faltando ou marca trocada entre a leitura e o envio', async () => {
    const entry = pending()
    await assertSucceeds(save(clean, entry))
    db = personal(env, JOAO)
    const proof = { ...entry.best, checked: [0, 1] }
    for (const invalid of [undefined, { ...proof, checked: [1] }, { ...proof, value: 4 }, { ...proof, assist: ['thin'] }]) {
      await assertFails(commitValidation(ANA, clean.id, coach, invalid))
    }
    await assertSucceeds(commitValidation(ANA, clean.id, coach, proof))
    db = aluno(env, ANA)
    const validated = (await read()).skills[clean.id]
    await assertFails(save(clean, { ...validated, best: { ...entry.best, value: 5 } }))
    const next = addAttempt(clean, validated, attempt({ value: 5 }), options)
    await assertSucceeds(save(clean, next))
    expect((await read()).skills[clean.id].best).toEqual(entry.best)
  })

  test('conquista anterior ao checklist aceita outra tentativa e só troca a marca por uma confirmação completa', async () => {
    const old = { ...pending(), status: 'conquistada' }
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users', ANA, 'skills', 'progress'),
      skillProgressData({ lastSkill: clean.id, skills: { [clean.id]: old } })))
    await assertSucceeds(save(clean, addAttempt(clean, old, attempt({ value: 4 }))))
    await assertFails(save(clean, { ...old, best: { ...old.best, value: 5 } }))
    await assertSucceeds(save(clean, addAttempt(clean, old, attempt({ value: 5, checked: [0, 1] }))))
  })
})
