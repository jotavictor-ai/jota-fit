import { describe, expect, test } from 'vitest'
import catalogJson from '../../../public/catalog/skills.v1.json'
import { indexCatalog } from './catalog.js'
import { addAttempt, confirmTechnique, conquer } from './model.js'
import { formatTodayLine, readSkillSummary } from './reading.js'

const catalog = indexCatalog(catalogJson)
const skill = (id) => catalog.byId.get(id)
const progressWith = (id, entry) => ({ skills: entry ? { [id]: entry } : {} })
const date = '2026-10-13'

describe('readSkillSummary', () => {
  test('reps: disponível sem tentativas e em progresso com falta de reps, séries ou ambos', () => {
    const pike = skill('pike-inclinada') // 3 x 8 reps, prereq flexao
    const unlocked = { skills: { flexao: conquer(null, '2026-09-10') } }

    const available = readSkillSummary(pike, unlocked)
    expect(available.state).toBe('disponivel')
    expect(available.todayLine).toBe('3 × 8')
    expect(available.criterionText).toBe(pike.criterion)
    expect(available.fraction).toBe(0)
    expect(available.percent).toBe(0)
    expect(available.remainingText).toBe('Nenhuma tentativa ainda')
    expect(available.bestText).toBeNull()

    // 3 x 5 de 3 x 8 -> faltam 3 repetições por série (63%)
    const progReps = addAttempt(pike, null, { date, value: 5, sets: 3 })
    const rReps = readSkillSummary(pike, { skills: { ...unlocked.skills, [pike.id]: progReps } })
    expect(rReps.state).toBe('em_progresso')
    expect(rReps.fraction).toBeCloseTo(5 / 8, 5)
    expect(rReps.percent).toBe(63)
    expect(rReps.remainingText).toBe('Faltam 3 repetições por série')
    expect(rReps.bestText).toBe('3 × 5')

    // Singular: 3 x 7 de 3 x 8 -> falta 1 repetição por série
    const progOneRep = addAttempt(pike, null, { date, value: 7, sets: 3 })
    expect(readSkillSummary(pike, progressWith(pike.id, progOneRep)).remainingText).toBe('Falta 1 repetição por série')

    // Faltam só séries: 2 x 8 de 3 x 8 -> falta 1 série
    const progSets = addAttempt(pike, null, { date, value: 8, sets: 2 })
    const rSets = readSkillSummary(pike, progressWith(pike.id, progSets))
    expect(rSets.fraction).toBeCloseTo(2 / 3, 5)
    expect(rSets.remainingText).toBe('Falta 1 série')

    // Faltam reps e séries: 1 x 6 de 3 x 8 -> faltam 2 repetições e 2 séries
    const progBoth = addAttempt(pike, null, { date, value: 6, sets: 1 })
    const rBoth = readSkillSummary(pike, progressWith(pike.id, progBoth))
    expect(rBoth.fraction).toBeCloseTo((6 / 8) * (1 / 3), 5)
    expect(rBoth.remainingText).toBe('Faltam 2 repetições e 2 séries')

    // Critério batido mas ainda não marcado como conquistada
    const hit = addAttempt(pike, null, { date, value: 8, sets: 3 })
    const rHit = readSkillSummary(pike, progressWith(pike.id, hit))
    expect(rHit.fraction).toBe(1)
    expect(rHit.met).toBe(true)
    expect(rHit.remainingText).toBe('Critério batido. Marque como conquistada.')
    expect(readSkillSummary(pike, progressWith(pike.id, hit), { own: false }).remainingText).toBe('Critério batido numa tentativa.')
  })

  test('tempo (hold) e unilateral (perSide): série única e múltiplas séries', () => {
    const wall = skill('parada-parede-costas') // 30 s, 1 série
    const eWall = addAttempt(wall, null, { date, value: 20, sets: 1 })
    const rWall = readSkillSummary(wall, progressWith(wall.id, eWall))
    expect(rWall.todayLine).toBe('30 s')
    expect(rWall.fraction).toBeCloseTo(20 / 30, 5)
    expect(rWall.percent).toBe(67)
    expect(rWall.remainingText).toBe('Faltam 10 segundos')

    const eWallOne = addAttempt(wall, null, { date, value: 29, sets: 1 })
    expect(readSkillSummary(wall, progressWith(wall.id, eWallOne)).remainingText).toBe('Falta 1 segundo')

    const free = skill('parada-livre') // 3 x 10 s
    const eFree = addAttempt(free, null, { date, value: 7, sets: 3 })
    const rFree = readSkillSummary(free, progressWith(free.id, eFree))
    expect(rFree.todayLine).toBe('3 × 10 s')
    expect(rFree.fraction).toBeCloseTo(0.7, 5)
    expect(rFree.remainingText).toBe('Faltam 3 segundos por série')

    const archer = skill('archer-flexao') // 5 de cada lado, 1 série
    const eArcher = addAttempt(archer, null, { date, value: 3, sets: 1 })
    const rArcher = readSkillSummary(archer, progressWith(archer.id, eArcher))
    expect(rArcher.todayLine).toBe('5 de cada lado')
    expect(rArcher.remainingText).toBe('Faltam 2 repetições de cada lado')

    const sidePlank = skill('prancha-lateral') // 45 s de cada lado
    const eSide = addAttempt(sidePlank, null, { date, value: 44, sets: 1 })
    const rSide = readSkillSummary(sidePlank, progressWith(sidePlank.id, eSide))
    expect(rSide.todayLine).toBe('45 s de cada lado')
    expect(rSide.remainingText).toBe('Falta 1 segundo de cada lado')
  })

  test('elástico: faixa exata, qualquer elástico, opcional e tentativa com faixa errada', () => {
    const medium = skill('hspu-straddle-elastico-medio') // 3 x 3, assist: 'medium'
    expect(formatTodayLine(medium)).toBe('3 × 3 · elástico médio')

    // Tentativa com faixa errada (forte em vez de médio) -> fração 0 e aviso claro da faixa
    const wrongBand = addAttempt(medium, null, { date, value: 3, sets: 3, assist: ['strong'] })
    const rWrong = readSkillSummary(medium, progressWith(medium.id, wrongBand))
    expect(rWrong.state).toBe('em_progresso')
    expect(rWrong.fraction).toBe(0)
    expect(rWrong.bestText).toBeNull()
    expect(rWrong.remainingText).toBe('Falta fazer com elástico médio')

    // Tentativa com a faixa certa (médio): 3 x 2 de 3 x 3
    const rightBand = addAttempt(medium, wrongBand, { date, value: 2, sets: 3, assist: ['medium'] })
    const rRight = readSkillSummary(medium, progressWith(medium.id, rightBand))
    expect(rRight.fraction).toBeCloseTo(2 / 3, 5)
    expect(rRight.bestText).toBe('3 × 2 · elástico médio')
    expect(rRight.remainingText).toBe('Falta 1 repetição por série')

    // Qualquer elástico (pike-elastico): tentativa sem elástico não conta
    const pikeBand = skill('pike-elastico')
    expect(formatTodayLine(pikeBand)).toBe('3 × 8 · com elástico')
    const freeAttempt = addAttempt(pikeBand, null, { date, value: 8, sets: 3 })
    const rNoBand = readSkillSummary(pikeBand, progressWith(pikeBand.id, freeAttempt))
    expect(rNoBand.fraction).toBe(0)
    expect(rNoBand.remainingText).toBe('Falta fazer com elástico')

    // Degrau sem elástico (barra-explosiva): tentativa com elástico não conta
    const explosive = skill('barra-explosiva')
    const assistedOnly = addAttempt(explosive, null, { date, value: 5, sets: 1, assist: ['medium'] })
    const rAssisted = readSkillSummary(explosive, progressWith(explosive.id, assistedOnly))
    expect(rAssisted.fraction).toBe(0)
    expect(rAssisted.remainingText).toBe('Falta fazer sem elástico')

    // Elástico opcional (transicao-pendulo)
    const transicao = skill('transicao-pendulo')
    expect(formatTodayLine(transicao)).toBe('3 × 3 · com ou sem elástico')
  })

  test('techCheck: reps abaixo da meta, aguardando 2 itens, aguardando 1 item e conquistada', () => {
    const clean = skill('muscle-up-limpo') // 1 x 3 reps + 2 techCheck items
    expect(formatTodayLine(clean)).toBe('3 reps')

    // 2 reps -> falta 1 repetição e confirmar a técnica; fração = (2/3)/3
    const twoReps = addAttempt(clean, null, { date, value: 2, sets: 1 })
    const rTwo = readSkillSummary(clean, progressWith(clean.id, twoReps))
    expect(rTwo.state).toBe('em_progresso')
    expect(rTwo.fraction).toBeCloseTo((2 / 3) / 3, 5)
    expect(rTwo.pendingTechnique).toBe(false)
    expect(rTwo.remainingText).toBe('Falta 1 repetição e confirmar a técnica')

    // 3 reps sem checklist -> aguardando_tecnica, 2 itens faltando, fração = 1/3
    const threeNoCheck = addAttempt(clean, null, { date, value: 3, sets: 1 })
    const rPending2 = readSkillSummary(clean, progressWith(clean.id, threeNoCheck))
    expect(rPending2.state).toBe('em_progresso')
    expect(rPending2.fraction).toBeCloseTo(1 / 3, 5)
    expect(rPending2.pendingTechnique).toBe(true)
    expect(rPending2.remainingText).toBe('Faltam 2 itens de técnica para confirmar')

    // 1 de 2 itens confirmados -> 1 item faltando, fração = 2/3
    const partial = confirmTechnique(clean, threeNoCheck, threeNoCheck.best, [0], date)
    const rPending1 = readSkillSummary(clean, progressWith(clean.id, partial))
    expect(rPending1.fraction).toBeCloseTo(2 / 3, 5)
    expect(rPending1.pendingTechnique).toBe(true)
    expect(rPending1.remainingText).toBe('Falta 1 item de técnica para confirmar')

    // 2 de 2 itens confirmados -> conquistada, fração = 1
    const done = confirmTechnique(clean, partial, partial.best, [0, 1], date)
    const rDone = readSkillSummary(clean, progressWith(clean.id, done))
    expect(rDone.state).toBe('conquistada')
    expect(rDone.fraction).toBe(1)
    expect(rDone.pendingTechnique).toBe(false)
    expect(rDone.remainingText).toMatch(/^Conquistada em /)
  })

  test('bloqueada: mostra pré-requisitos que faltam com catálogo e fallback sem catálogo', () => {
    const pikeBand = skill('pike-elastico') // prereq: pike-inclinada
    const rWithCatalog = readSkillSummary(pikeBand, { skills: {} }, { catalog })
    expect(rWithCatalog.state).toBe('bloqueada')
    expect(rWithCatalog.fraction).toBe(0)
    expect(rWithCatalog.remainingText).toBe('Precisa de Pike com as mãos no alto')
    expect(rWithCatalog.missingPrereqs.map((item) => item.id)).toEqual(['pike-inclinada'])

    const rNoCatalog = readSkillSummary(pikeBand, { skills: {} })
    expect(rNoCatalog.state).toBe('bloqueada')
    expect(rNoCatalog.remainingText).toBe('Conquiste o degrau anterior ou teste agora')

    const press = skill('press-handstand') // 3 prereqs
    const rMulti = readSkillSummary(press, { skills: {} }, { catalog })
    expect(rMulti.remainingText).toContain('e mais 1')
    expect(rMulti.missingPrereqs).toHaveLength(3)
  })

  test('conquistada e aguardando validação (própria e visão do personal)', () => {
    const wall = skill('parada-parede-barriga')
    const won = conquer(addAttempt(wall, null, { date: '2026-10-12', value: 30, sets: 1 }), '2026-10-12')

    // Sem personal -> conquistada
    const rWon = readSkillSummary(wall, progressWith(wall.id, won))
    expect(rWon.state).toBe('conquistada')
    expect(rWon.fraction).toBe(1)
    expect(rWon.percent).toBe(100)
    expect(rWon.remainingText).toBe('Conquistada em 12 de out')
    expect(rWon.validationText).toBeNull()

    // Com personal ativo desde antes -> aguardando validação
    const rWaiting = readSkillSummary(wall, progressWith(wall.id, won), { coachSince: '2026-10-01', coachName: 'João Victor' })
    expect(rWaiting.state).toBe('aguardando')
    expect(rWaiting.fraction).toBe(1)
    expect(rWaiting.remainingText).toBe('Aguardando João validar')
    expect(rWaiting.validationText).toBe(`Os ${wall.xp} XP entram com a validação.`)

    // Visão do personal
    const rCoach = readSkillSummary(wall, progressWith(wall.id, won), { coachSince: '2026-10-01', own: false })
    expect(rCoach.state).toBe('aguardando')
    expect(rCoach.remainingText).toBe('Aguardando a sua validação')
    expect(rCoach.validationText).toBeNull()

    // Validada pelo personal
    const validated = {
      ...won,
      validatedBy: { uid: 'coach1', name: 'João Victor', at: new Date('2026-10-14T15:00:00Z') },
    }
    const rValidated = readSkillSummary(wall, progressWith(wall.id, validated), { coachSince: '2026-10-01', coachName: 'João' })
    expect(rValidated.state).toBe('conquistada')
    expect(rValidated.fraction).toBe(1)
    expect(rValidated.validationText).toContain('Validada por João')
    expect(rValidated.validationText).toContain(`${wall.xp} XP confirmados`)
  })

  test('offline sem documento de progresso devolve leitura segura sem quebrar', () => {
    const pike = skill('pike-inclinada')
    const offline = readSkillSummary(pike, null)
    expect(offline.hasProgress).toBe(false)
    expect(offline.state).toBeNull()
    expect(offline.todayLine).toBe('3 × 8')
    expect(offline.criterionText).toBe(pike.criterion)
    expect(offline.fraction).toBe(0)
    expect(offline.remainingText).toBe('Seu progresso aparece quando a internet voltar.')
  })

  test('nunca gera travessão em nenhuma das 130 skills do catálogo', () => {
    for (const item of catalog.skills) {
      const r = readSkillSummary(item, { skills: {} }, { catalog })
      for (const field of [r.todayLine, r.criterionText, r.remainingText]) {
        expect(field, item.id).not.toMatch(/[—–]/)
      }
      expect(r.todayLine.length, item.id).toBeGreaterThan(0)
      expect(r.criterionText.length, item.id).toBeGreaterThan(0)
    }
  })
})
