import { describe, expect, test } from 'vitest'
import { suggestNutritionTargets } from '../food/targets.js'
import {
  INTAKE_KEYS,
  STEPS,
  activityFor,
  answerText,
  answersFromIntake,
  buildIntake,
  clearDraft,
  entryRedirect,
  firstOpenStep,
  intakeProblem,
  introLines,
  nextStep,
  nutritionGoalFor,
  previousStep,
  readDraft,
  remainingSteps,
  saveDraft,
  shouldRecordWeight,
  skipStep,
  stepAnswer,
  stepProblem,
  suggestTargets,
  summaryRows,
  toggleOption,
  SETUPS,
  FOODS,
} from './model.js'

const YEAR = { year: 2026 }

// Respostas completas, como a conversa deixa no fim.
function complete(overrides = {}) {
  return {
    goal: 'ganhar_massa',
    experience: 'intermediario',
    daysPerWeek: 4,
    sessionMin: 60,
    setup: ['academia', 'barra_paralelas'],
    limitations: ['joelho'],
    limitationsNote: 'Dor no joelho direito ao agachar fundo.',
    sex: 'feminino',
    birthYear: 1995,
    heightCm: 165,
    weightKg: 62.5,
    targetWeightKg: 60,
    food: ['sem_lactose'],
    foodNote: null,
    ...overrides,
  }
}

function memoryStorage() {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    keys: () => [...map.keys()],
  }
}

describe('ordem das perguntas', () => {
  test('uma por tela, na ordem do TASK: objetivo, experiência, dias, tempo, local, limitações, corpo, peso, alimentação', () => {
    expect(STEPS).toEqual(['objetivo', 'experiencia', 'dias', 'tempo', 'local', 'limitacoes', 'sobre', 'peso', 'alimentacao'])
    expect(nextStep('objetivo')).toBe('experiencia')
    expect(nextStep('alimentacao')).toBeNull()
    expect(previousStep('experiencia')).toBe('objetivo')
    expect(previousStep('objetivo')).toBeNull()
  })

  test('retomar onde parou: a primeira pergunta sem resposta; tudo respondido é null', () => {
    expect(firstOpenStep({})).toBe('objetivo')
    expect(firstOpenStep({ goal: 'forca', experience: 'iniciante' })).toBe('dias')
    expect(firstOpenStep({ ...complete(), sessionMin: undefined })).toBe('tempo')
    // Resposta inválida (rascunho de outra versão) conta como aberta.
    expect(firstOpenStep({ ...complete(), daysPerWeek: 9 })).toBe('dias')
    expect(firstOpenStep(complete())).toBeNull()
    expect(remainingSteps({})).toBe(9)
    expect(remainingSteps({ goal: 'forca', experience: 'iniciante' })).toBe(7)
    expect(remainingSteps(complete())).toBe(0)
  })

  test('limitações “Nenhuma” é lista vazia (respondida); sem tocar em nada continua aberta', () => {
    const { goal, experience, daysPerWeek, sessionMin, setup } = complete()
    const before = { goal, experience, daysPerWeek, sessionMin, setup }
    expect(firstOpenStep(before)).toBe('limitacoes')
    expect(firstOpenStep({ ...before, limitationsNote: '   ' })).toBe('limitacoes')
    expect(firstOpenStep({ ...before, limitations: [] })).toBe('sobre')
  })

  test('pular: só a alimentação (opcional) vira “não informado”; pergunta obrigatória não pula', () => {
    const answers = { ...complete(), food: undefined, foodNote: undefined }
    expect(firstOpenStep(answers)).toBe('alimentacao')
    const skipped = skipStep('alimentacao', answers)
    expect(skipped.food).toEqual([])
    expect(skipped.foodNote).toBeNull()
    expect(firstOpenStep(skipped)).toBeNull()
    expect(skipStep('peso', answers)).toBe(answers)
  })
})

describe('validação de cada pergunta', () => {
  test('escolha única: valor fora da lista não passa', () => {
    expect(stepProblem('objetivo', {})).toMatch(/objetivo/)
    expect(stepProblem('objetivo', { goal: 'secar' })).toMatch(/objetivo/)
    expect(stepProblem('objetivo', { goal: 'calistenia' })).toBeNull()
    expect(stepProblem('experiencia', { experience: 'pro' })).not.toBeNull()
    expect(stepProblem('dias', { daysPerWeek: 7 })).not.toBeNull()
    expect(stepProblem('dias', { daysPerWeek: 2 })).toBeNull()
    expect(stepProblem('tempo', { sessionMin: 50 })).not.toBeNull()
    expect(stepProblem('tempo', { sessionMin: 90 })).toBeNull()
  })

  test('local: pelo menos um; limitações: nota até 280', () => {
    expect(stepProblem('local', { setup: [] })).toMatch(/pelo menos um/)
    expect(stepProblem('local', { setup: ['casa_halteres'] })).toBeNull()
    expect(stepProblem('limitacoes', {})).toMatch(/Nenhuma/)
    expect(stepProblem('limitacoes', { limitations: [], limitationsNote: 'x'.repeat(281) })).toMatch(/280/)
    expect(stepProblem('limitacoes', { limitations: ['ombro'], limitationsNote: '' })).toBeNull()
  })

  test('sobre você: sexo, ano de nascimento inteiro de 1920 a 2020 e altura de 100 a 250 cm', () => {
    const ok = { sex: 'masculino', birthYear: 1990, heightCm: 178 }
    expect(stepProblem('sobre', ok)).toBeNull()
    expect(stepProblem('sobre', { ...ok, sex: null })).toMatch(/sexo/i)
    expect(stepProblem('sobre', { ...ok, birthYear: 1919 })).toMatch(/1920/)
    expect(stepProblem('sobre', { ...ok, birthYear: 1990.5 })).toMatch(/1920/)
    expect(stepProblem('sobre', { ...ok, heightCm: 18 })).toMatch(/100 e 250/)
  })

  test('peso: atual obrigatório de 30 a 300 kg; desejado opcional na mesma faixa', () => {
    expect(stepProblem('peso', {})).toMatch(/peso/i)
    expect(stepProblem('peso', { weightKg: 29 })).toMatch(/30 e 300/)
    expect(stepProblem('peso', { weightKg: 82.4, targetWeightKg: null })).toBeNull()
    expect(stepProblem('peso', { weightKg: 82.4, targetWeightKg: 10 })).toMatch(/desejado/)
  })

  test('ficha inteira: aponta a primeira pergunta com problema', () => {
    expect(intakeProblem(complete())).toBeNull()
    expect(intakeProblem(complete({ heightCm: 300 }))).toEqual({ step: 'sobre', message: expect.stringMatching(/altura/i) })
  })
})

describe('resposta de uma tela', () => {
  test('guarda só as chaves da pergunta e resolve os opcionais', () => {
    expect(stepAnswer('dias', { daysPerWeek: 4, goal: 'forca' })).toEqual({ daysPerWeek: 4 })
    expect(stepAnswer('limitacoes', { limitationsNote: ' joelho operado ' })).toEqual({ limitations: [], limitationsNote: 'joelho operado' })
    expect(stepAnswer('peso', { weightKg: 80 })).toEqual({ weightKg: 80, targetWeightKg: null })
    expect(stepAnswer('alimentacao', { food: ['vegetariano'], foodNote: 'sobrou de antes' })).toEqual({ food: ['vegetariano'], foodNote: null })
    expect(stepAnswer('alimentacao', { food: ['outro'], foodNote: 'vegano' })).toEqual({ food: ['outro'], foodNote: 'vegano' })
    const answered = { goal: 'forca', experience: 'iniciante', daysPerWeek: 3, sessionMin: 45, setup: ['academia'], ...stepAnswer('limitacoes', {}) }
    expect(firstOpenStep(answered)).toBe('sobre')
  })
})

describe('chips de várias escolhas', () => {
  test('“Só peso corporal” e “Sem restrição” são exclusivos; os outros somam e desmarcam', () => {
    expect(toggleOption(['academia'], 'barra_paralelas', SETUPS)).toEqual(['academia', 'barra_paralelas'])
    expect(toggleOption(['academia', 'barra_paralelas'], 'peso_corporal', SETUPS)).toEqual(['peso_corporal'])
    expect(toggleOption(['peso_corporal'], 'casa_halteres', SETUPS)).toEqual(['casa_halteres'])
    expect(toggleOption(['academia', 'casa_halteres'], 'academia', SETUPS)).toEqual(['casa_halteres'])
    expect(toggleOption(undefined, 'vegetariano', FOODS)).toEqual(['vegetariano'])
    expect(toggleOption(['vegetariano'], 'sem_restricao', FOODS)).toEqual(['sem_restricao'])
  })
})

describe('montagem da ficha', () => {
  test('chaves exatamente as das regras; listas sem repetição na ordem das opções; notas limpas; números arredondados', () => {
    const intake = buildIntake(
      complete({
        setup: ['barra_paralelas', 'academia', 'academia'],
        limitations: ['ombro', 'joelho'],
        limitationsNote: '  dor   no ombro  ',
        weightKg: 62.46,
        targetWeightKg: 59.94,
        food: ['outro', 'sem_lactose'],
        foodNote: '   ',
      }),
    )
    expect(Object.keys(intake).sort()).toEqual([...INTAKE_KEYS].sort())
    expect(intake.setup).toEqual(['academia', 'barra_paralelas'])
    expect(intake.limitations).toEqual(['joelho', 'ombro'])
    expect(intake.limitationsNote).toBe('dor no ombro')
    expect(intake.weightKg).toBe(62.5)
    expect(intake.targetWeightKg).toBe(59.9)
    expect(intake.food).toEqual(['sem_lactose', 'outro'])
    expect(intake.foodNote).toBeNull()
    expect(Number.isInteger(intake.daysPerWeek) && Number.isInteger(intake.sessionMin) && Number.isInteger(intake.birthYear)).toBe(true)
  })

  test('opcionais ausentes viram null ou lista vazia; editar parte da ficha salva e volta igual', () => {
    const intake = buildIntake(complete({ targetWeightKg: undefined, limitations: [], limitationsNote: undefined, food: [], foodNote: undefined }))
    expect(intake).toMatchObject({ targetWeightKg: null, limitations: [], limitationsNote: null, food: [], foodNote: null })
    const saved = buildIntake(complete())
    expect(buildIntake(answersFromIntake(saved))).toEqual(saved)
    expect(buildIntake({ ...answersFromIntake(saved), daysPerWeek: 3 })).toEqual({ ...saved, daysPerWeek: 3 })
  })
})

describe('resumo da ficha (“Seu ponto de partida” e o card do personal)', () => {
  test('uma linha por pergunta, com texto de gente; limitação em destaque', () => {
    const rows = summaryRows(buildIntake(complete()), YEAR)
    expect(rows.map((row) => row.step)).toEqual(STEPS)
    const byStep = Object.fromEntries(rows.map((row) => [row.step, row]))
    expect(byStep.objetivo.value).toBe('Ganhar massa')
    expect(byStep.dias).toMatchObject({ label: 'Frequência', value: '4 dias por semana' })
    expect(byStep.tempo).toMatchObject({ label: 'Duração', value: '60 min por treino' })
    expect(byStep.local.value).toBe('Academia completa · Barra e paralelas')
    expect(byStep.limitacoes).toMatchObject({ value: 'Joelho', note: 'Dor no joelho direito ao agachar fundo.', highlight: true })
    expect(byStep.sobre.value).toBe('Feminino · 31 anos · 1,65 m')
    expect(byStep.peso.value).toBe('62,5 kg → 60,0 kg')
    expect(byStep.alimentacao.value).toBe('Sem lactose')
  })

  test('sem limitação não destaca; alimentação pulada é “não informado”; compacto junta rotina e corpo', () => {
    const intake = buildIntake(complete({ limitations: [], limitationsNote: null, food: [], targetWeightKg: null }))
    const rows = summaryRows(intake, YEAR)
    const limits = rows.find((row) => row.step === 'limitacoes')
    expect(limits).toMatchObject({ value: 'Nenhuma', highlight: false })
    expect(rows.find((row) => row.step === 'alimentacao').value).toBe('Não informado')
    expect(rows.find((row) => row.step === 'peso').value).toBe('62,5 kg')
    const compact = summaryRows(intake, { ...YEAR, compact: true })
    expect(compact.map((row) => row.label)).toEqual(['Objetivo', 'Experiência', 'Rotina', 'Onde treina', 'Limitações', 'Corpo', 'Alimentação'])
    expect(compact.find((row) => row.label === 'Rotina').value).toBe('4 dias por semana · 60 min')
    expect(compact.find((row) => row.label === 'Corpo').value).toBe('Feminino · 31 anos · 1,65 m · 62,5 kg')
  })
})

describe('eco da resposta (ritmo de conversa)', () => {
  test('cada pergunta respondida vira uma frase curta', () => {
    const answers = complete()
    expect(answerText('objetivo', answers, YEAR)).toBe('Ganhar massa')
    expect(answerText('dias', answers, YEAR)).toBe('4 dias por semana')
    expect(answerText('tempo', answers, YEAR)).toBe('60 min por treino')
    expect(answerText('limitacoes', { limitations: [] }, YEAR)).toBe('Nenhuma')
    expect(answerText('limitacoes', { limitations: [], limitationsNote: 'Cirurgia no menisco' }, YEAR)).toBe('Contei na observação')
    expect(answerText('sobre', answers, YEAR)).toBe('Feminino · 31 anos · 1,65 m')
    expect(answerText('alimentacao', { food: [] }, YEAR)).toBe('Prefiro pular')
  })
})

describe('primeiras bolhas', () => {
  test('oi com o nome e para quem é; depois do convite, o “Pronto” vem antes; quem volta vê quanto falta', () => {
    expect(introLines({ name: 'Ana', coach: 'João', answers: {} })).toEqual(['Oi, Ana!', 'São 9 perguntas rápidas para João montar o seu treino. Leva menos de 2 minutos.'])
    expect(introLines({ name: 'Ana', coach: '', answers: {} })[1]).toBe('São 9 perguntas rápidas. Leva menos de 2 minutos.')
    expect(introLines({ name: 'Ana', coach: 'João', flash: 'Pronto. Agora você treina com João Victor.', answers: {} })[0]).toBe('Pronto. Agora você treina com João Victor.')
    expect(introLines({ name: 'Ana', answers: { goal: 'forca', experience: 'iniciante' } })).toEqual(['Que bom que voltou, Ana. Faltam 7 perguntas.'])
    const almost = { ...complete(), food: undefined }
    expect(introLines({ name: 'Ana', answers: almost })).toEqual(['Que bom que voltou, Ana. Falta 1 pergunta.'])
  })
})

describe('metas sugeridas a partir da ficha', () => {
  test('objetivo da dieta: perder gordura → perder, ganhar massa → ganhar; os outros seguem o peso desejado', () => {
    expect(nutritionGoalFor(complete({ goal: 'perder_gordura', targetWeightKg: null }))).toBe('perder')
    expect(nutritionGoalFor(complete({ goal: 'ganhar_massa', targetWeightKg: 55 }))).toBe('ganhar')
    expect(nutritionGoalFor(complete({ goal: 'saude', weightKg: 90, targetWeightKg: 80 }))).toBe('perder')
    expect(nutritionGoalFor(complete({ goal: 'forca', weightKg: 70, targetWeightKg: 75 }))).toBe('ganhar')
    expect(nutritionGoalFor(complete({ goal: 'condicionamento', weightKg: 70, targetWeightKg: 70.5 }))).toBe('manter')
    expect(nutritionGoalFor(complete({ goal: 'calistenia', targetWeightKg: null }))).toBe('manter')
  })

  test('atividade pelos dias de treino: 2 leve, 3 a 5 moderado, 6 alto', () => {
    expect(activityFor(2)).toBe('leve')
    expect(activityFor(3)).toBe('moderado')
    expect(activityFor(5)).toBe('moderado')
    expect(activityFor(6)).toBe('alto')
  })

  test('mesma conta de suggestNutritionTargets; o formulário leva o perfil e o peso desejado', () => {
    const intake = buildIntake(complete({ goal: 'perder_gordura', sex: 'masculino', birthYear: 1996, heightCm: 180, weightKg: 80, targetWeightKg: 75, daysPerWeek: 4 }))
    const { form } = suggestTargets(intake, YEAR)
    const expected = suggestNutritionTargets({ sex: 'masculino', birthYear: 1996, heightCm: 180, weightKg: 80, activity: 'moderado', goal: 'perder' }, YEAR)
    expect(form).toEqual({ sex: 'masculino', birthYear: 1996, heightCm: 180, activity: 'moderado', goal: 'perder', targetWeightKg: 75, ...expected })
  })

  test('sugestão fora dos limites das regras não vira card (a meta fica para a tela de metas)', () => {
    // 290 kg perdendo peso: 2 g/kg de proteína = 580 g, acima do teto de 500 g de nutrition/profile.
    const heavy = buildIntake(complete({ goal: 'perder_gordura', weightKg: 290, targetWeightKg: 200, heightCm: 190 }))
    expect(suggestTargets(heavy, YEAR)).toEqual({ error: expect.stringMatching(/Proteína/) })
  })
})

describe('peso do dia', () => {
  test('grava só quando ainda não há peso de hoje', () => {
    const today = '2026-10-15'
    expect(shouldRecordWeight(null, today)).toBe(true)
    expect(shouldRecordWeight({ last: { date: '2026-10-14', weightKg: 80 }, recent: [{ date: '2026-10-14', weightKg: 80 }] }, today)).toBe(true)
    expect(shouldRecordWeight({ last: { date: today, weightKg: 80 }, recent: [{ date: '2026-10-14', weightKg: 80 }, { date: today, weightKg: 80 }] }, today)).toBe(false)
  })
})

describe('rascunho no aparelho (retomar depois)', () => {
  test('guarda as respostas por pessoa com o prefixo jotafit: (sair do app apaga) e limpa ao concluir', () => {
    const storage = memoryStorage()
    saveDraft(storage, 'ana', { goal: 'forca', experience: 'iniciante', hack: 1 })
    expect(storage.keys().every((key) => key.startsWith('jotafit:'))).toBe(true)
    expect(readDraft(storage, 'ana')).toEqual({ goal: 'forca', experience: 'iniciante' })
    expect(readDraft(storage, 'beto')).toBeNull()
    clearDraft(storage, 'ana')
    expect(readDraft(storage, 'ana')).toBeNull()
  })

  test('rascunho corrompido ou sem armazenamento não quebra', () => {
    const storage = memoryStorage()
    storage.setItem('jotafit:ficha:ana', '{quebrado')
    expect(readDraft(storage, 'ana')).toBeNull()
    expect(readDraft(undefined, 'ana')).toBeNull()
    expect(() => saveDraft(undefined, 'ana', { goal: 'forca' })).not.toThrow()
  })
})

describe('quando a ficha abre sozinha', () => {
  const joao = { name: 'João Victor' }
  const nova = { name: 'Ana Souza', isNew: true }

  test('conta nova: primeiro o nome, depois a ficha (uma vez); conta antiga nunca é levada', () => {
    expect(entryRedirect({ ...nova, name: '' }, '/')).toBe('/bem-vindo')
    expect(entryRedirect({ ...nova, name: '' }, '/bem-vindo')).toBeNull()
    expect(entryRedirect(nova, '/')).toBe('/ficha')
    expect(entryRedirect(nova, '/treino')).toBe('/ficha')
    expect(entryRedirect(nova, '/ficha')).toBeNull()
    expect(entryRedirect({ ...nova, isNew: false }, '/')).toBeNull()
    expect(entryRedirect(joao, '/')).toBeNull()
    expect(entryRedirect(joao, '/comida')).toBeNull()
  })
})
