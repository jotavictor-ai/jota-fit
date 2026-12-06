// Ficha do aluno (sem Firebase), testado em model.test.js. Documento users/{uid}/intake/main, gravado inteiro
// no fim da conversa (as listas, os limites e as chaves são os mesmos de firestore.rules). Enquanto a
// conversa não acaba, as respostas ficam num rascunho no aparelho: fechar o app e voltar retoma de onde parou.
import { STORAGE_PREFIX } from '../session.js'
import { SEXES, profileProblem, suggestNutritionTargets } from '../food/targets.js'

export { SEXES }

export const GOALS = [
  { id: 'perder_gordura', label: 'Perder gordura' },
  { id: 'ganhar_massa', label: 'Ganhar massa' },
  { id: 'forca', label: 'Ganhar força' },
  { id: 'condicionamento', label: 'Condicionamento' },
  { id: 'saude', label: 'Saúde e bem-estar' },
  { id: 'calistenia', label: 'Skills de calistenia', hint: 'Barra, parada de mão, muscle-up' },
]

export const EXPERIENCES = [
  { id: 'iniciante', label: 'Iniciante', hint: 'Começando agora ou voltando depois de um tempo parado' },
  { id: 'intermediario', label: 'Intermediário', hint: 'Treino com constância há 6 meses ou mais' },
  { id: 'avancado', label: 'Avançado', hint: 'Mais de 2 anos treinando sério' },
]

export const DAYS = [2, 3, 4, 5, 6]
export const DURATIONS = [30, 45, 60, 90]

// `only`: marcar desmarca as outras (e marcar outra desmarca ela).
export const SETUPS = [
  { id: 'academia', label: 'Academia completa' },
  { id: 'casa_halteres', label: 'Casa com halteres' },
  { id: 'peso_corporal', label: 'Só peso corporal', only: true },
  { id: 'barra_paralelas', label: 'Barra e paralelas' },
]

export const LIMITATIONS = [
  { id: 'joelho', label: 'Joelho' },
  { id: 'lombar', label: 'Lombar' },
  { id: 'ombro', label: 'Ombro' },
  { id: 'punho_cotovelo', label: 'Punho ou cotovelo' },
  { id: 'quadril', label: 'Quadril' },
  { id: 'tornozelo', label: 'Tornozelo' },
  { id: 'pescoco', label: 'Pescoço' },
  { id: 'pressao_alta', label: 'Pressão alta' },
]

export const FOODS = [
  { id: 'sem_restricao', label: 'Sem restrição', only: true },
  { id: 'vegetariano', label: 'Vegetariano' },
  { id: 'sem_lactose', label: 'Sem lactose' },
  { id: 'sem_gluten', label: 'Sem glúten' },
  { id: 'outro', label: 'Outro' },
]

export const LIMITS = { birthYear: [1920, 2020], heightCm: [100, 250], weightKg: [30, 300] }
export const NOTE_MAX = 280
export const FOOD_NOTE_MAX = 140

export const INTAKE_KEYS = ['goal', 'experience', 'daysPerWeek', 'sessionMin', 'setup', 'limitations', 'limitationsNote', 'sex', 'birthYear', 'heightCm', 'weightKg', 'targetWeightKg', 'food', 'foodNote']

// Uma pergunta por tela, nesta ordem. `keys`: o que cada uma responde. Só a alimentação dá para pular.
export const STEPS = ['objetivo', 'experiencia', 'dias', 'tempo', 'local', 'limitacoes', 'sobre', 'peso', 'alimentacao']

export const STEP_KEYS = {
  objetivo: ['goal'],
  experiencia: ['experience'],
  dias: ['daysPerWeek'],
  tempo: ['sessionMin'],
  local: ['setup'],
  limitacoes: ['limitations', 'limitationsNote'],
  sobre: ['sex', 'birthYear', 'heightCm'],
  peso: ['weightKg', 'targetWeightKg'],
  alimentacao: ['food', 'foodNote'],
}

export const OPTIONAL_STEPS = new Set(['alimentacao'])

// Escolha única: um toque responde e já vai para a próxima.
export const AUTO_STEPS = new Set(['objetivo', 'experiencia', 'dias', 'tempo'])

const has = (options, id) => options.some((option) => (typeof option === 'object' ? option.id === id : option === id))
const inRange = (value, [min, max]) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
const noteLength = (value) => cleanNote(value)?.length ?? 0

export function cleanNote(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text || null
}

// Lista sem repetição e na ordem das opções (o que as regras e o resumo esperam).
function cleanList(list, options) {
  const chosen = new Set(Array.isArray(list) ? list : [])
  return options.filter((option) => chosen.has(option.id)).map((option) => option.id)
}

const round1 = (value) => Math.round(value * 10) / 10

// Problema da resposta de uma pergunta (texto para a tela) ou null.
export function stepProblem(step, answers = {}) {
  switch (step) {
    case 'objetivo':
      return has(GOALS, answers.goal) ? null : 'Escolha o seu objetivo.'
    case 'experiencia':
      return has(EXPERIENCES, answers.experience) ? null : 'Escolha o seu nível.'
    case 'dias':
      return DAYS.includes(answers.daysPerWeek) ? null : 'Escolha quantos dias por semana.'
    case 'tempo':
      return DURATIONS.includes(answers.sessionMin) ? null : 'Escolha quanto tempo por treino.'
    case 'local':
      return cleanList(answers.setup, SETUPS).length ? null : 'Marque pelo menos um lugar.'
    case 'limitacoes':
      if (!Array.isArray(answers.limitations) && !cleanNote(answers.limitationsNote)) return 'Marque “Nenhuma” ou o que incomoda.'
      return noteLength(answers.limitationsNote) > NOTE_MAX ? `Use até ${NOTE_MAX} caracteres.` : null
    case 'sobre':
      if (!has(SEXES, answers.sex)) return 'Escolha o sexo.'
      if (!Number.isInteger(answers.birthYear) || !inRange(answers.birthYear, LIMITS.birthYear)) return `Ano de nascimento entre ${LIMITS.birthYear[0]} e ${LIMITS.birthYear[1]}.`
      return inRange(answers.heightCm, LIMITS.heightCm) ? null : 'Altura entre 100 e 250 cm.'
    case 'peso':
      if (answers.weightKg == null) return 'Digite o seu peso de hoje.'
      if (!inRange(answers.weightKg, LIMITS.weightKg)) return 'Peso entre 30 e 300 kg.'
      return answers.targetWeightKg == null || inRange(answers.targetWeightKg, LIMITS.weightKg) ? null : 'Peso desejado entre 30 e 300 kg.'
    case 'alimentacao':
      return noteLength(answers.foodNote) > FOOD_NOTE_MAX ? `Use até ${FOOD_NOTE_MAX} caracteres.` : null
    default:
      return 'Pergunta desconhecida.'
  }
}

// Respondida = chegou a uma resposta válida (pular a alimentação também responde: lista vazia).
function isAnswered(step, answers) {
  if (step === 'alimentacao') return Array.isArray(answers.food) && stepProblem(step, answers) == null
  if (step === 'limitacoes') return Array.isArray(answers.limitations) && stepProblem(step, answers) == null
  if (step === 'peso') return answers.targetWeightKg !== undefined && stepProblem(step, answers) == null
  return stepProblem(step, answers) == null
}

// Onde retomar: a primeira pergunta sem resposta válida. Tudo respondido: null.
export function firstOpenStep(answers = {}) {
  return STEPS.find((step) => !isAnswered(step, answers)) ?? null
}

export function remainingSteps(answers = {}) {
  return STEPS.filter((step) => !isAnswered(step, answers)).length
}

export function nextStep(step) {
  const index = STEPS.indexOf(step)
  return index >= 0 && index < STEPS.length - 1 ? STEPS[index + 1] : null
}

export function previousStep(step) {
  const index = STEPS.indexOf(step)
  return index > 0 ? STEPS[index - 1] : null
}

// "Pular" numa pergunta opcional: a resposta vira "não informado". Obrigatória: nada muda.
export function skipStep(step, answers) {
  if (!OPTIONAL_STEPS.has(step)) return answers
  return { ...answers, food: [], foodNote: null }
}

// Liga e desliga um chip de várias escolhas, respeitando os exclusivos (`only`).
export function toggleOption(list, id, options) {
  const current = Array.isArray(list) ? list : []
  if (current.includes(id)) return current.filter((item) => item !== id)
  const option = options.find((item) => item.id === id)
  if (!option) return current
  if (option.only) return [id]
  const exclusive = new Set(options.filter((item) => item.only).map((item) => item.id))
  return cleanList([...current.filter((item) => !exclusive.has(item)), id], options)
}

// A resposta de uma tela pronta para guardar: só as chaves dela, com os opcionais resolvidos (limitação sem
// chip = “Nenhuma”, sem peso desejado = null, observação de “Outro” só com “Outro” marcado).
export function stepAnswer(step, values) {
  switch (step) {
    case 'limitacoes':
      return { limitations: cleanList(values.limitations, LIMITATIONS), limitationsNote: cleanNote(values.limitationsNote) }
    case 'peso':
      return { weightKg: values.weightKg, targetWeightKg: values.targetWeightKg ?? null }
    case 'alimentacao': {
      const food = cleanList(values.food, FOODS)
      return { food, foodNote: food.includes('outro') ? cleanNote(values.foodNote) : null }
    }
    default:
      return Object.fromEntries((STEP_KEYS[step] ?? []).map((key) => [key, values[key]]))
  }
}

// A primeira pergunta com problema na ficha inteira (antes de gravar) ou null.
export function intakeProblem(answers) {
  for (const step of STEPS) {
    const message = stepProblem(step, answers)
    if (message) return { step, message }
  }
  return null
}

// Documento como as regras aceitam (sem updatedAt, que vem do servidor). Supõe respostas válidas.
export function buildIntake(answers) {
  return {
    goal: answers.goal,
    experience: answers.experience,
    daysPerWeek: Math.round(answers.daysPerWeek),
    sessionMin: Math.round(answers.sessionMin),
    setup: cleanList(answers.setup, SETUPS),
    limitations: cleanList(answers.limitations, LIMITATIONS),
    limitationsNote: cleanNote(answers.limitationsNote),
    sex: answers.sex,
    birthYear: Math.round(answers.birthYear),
    heightCm: round1(answers.heightCm),
    weightKg: round1(answers.weightKg),
    targetWeightKg: answers.targetWeightKg == null ? null : round1(answers.targetWeightKg),
    food: cleanList(answers.food, FOODS),
    foodNote: cleanNote(answers.foodNote),
  }
}

// Ficha gravada → respostas (editar uma pergunta parte do que já está salvo).
export function answersFromIntake(intake) {
  return Object.fromEntries(INTAKE_KEYS.map((key) => [key, intake?.[key] ?? (['setup', 'limitations', 'food'].includes(key) ? [] : null)]))
}

// ---------- resumo ----------

const label = (options, id) => options.find((option) => option.id === id)?.label ?? '–'
const labels = (options, ids) => cleanList(ids, options).map((id) => label(options, id))
const KG = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const METERS = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function ageFrom(birthYear, year = new Date().getFullYear()) {
  return Number.isInteger(birthYear) ? year - birthYear : null
}

function aboutText(intake, year) {
  const age = ageFrom(intake.birthYear, year)
  return [label(SEXES, intake.sex), age != null ? `${age} anos` : null, intake.heightCm ? `${METERS.format(intake.heightCm / 100)} m` : null].filter(Boolean).join(' · ')
}

function weightText(intake) {
  if (intake.weightKg == null) return '–'
  const now = `${KG.format(intake.weightKg)} kg`
  return intake.targetWeightKg != null ? `${now} → ${KG.format(intake.targetWeightKg)} kg` : now
}

// Linhas do resumo: uma por pergunta (`step` abre a edição dela). `compact` (card do personal): rotina e corpo
// numa linha cada. A limitação vem em destaque quando existe (o personal adapta os exercícios).
export function summaryRows(intake, { year = new Date().getFullYear(), compact = false } = {}) {
  const limits = labels(LIMITATIONS, intake.limitations)
  const foods = labels(FOODS, intake.food)
  const limitations = {
    step: 'limitacoes',
    label: 'Limitações',
    value: limits.length ? limits.join(' · ') : intake.limitationsNote ? 'Ver observação' : 'Nenhuma',
    note: intake.limitationsNote ?? null,
    highlight: limits.length > 0 || Boolean(intake.limitationsNote),
  }
  const food = { step: 'alimentacao', label: 'Alimentação', value: foods.length ? foods.join(' · ') : 'Não informado', note: intake.foodNote ?? null }
  const head = [
    { step: 'objetivo', label: 'Objetivo', value: label(GOALS, intake.goal) },
    { step: 'experiencia', label: 'Experiência', value: label(EXPERIENCES, intake.experience) },
  ]
  const place = { step: 'local', label: 'Onde treina', value: labels(SETUPS, intake.setup).join(' · ') || '–' }
  if (compact) {
    return [
      ...head,
      { step: 'dias', label: 'Rotina', value: `${intake.daysPerWeek} dias por semana · ${intake.sessionMin} min` },
      place,
      limitations,
      { step: 'sobre', label: 'Corpo', value: [aboutText(intake, year), weightText(intake)].filter(Boolean).join(' · ') },
      food,
    ]
  }
  return [
    ...head,
    { step: 'dias', label: 'Frequência', value: `${intake.daysPerWeek} dias por semana` },
    { step: 'tempo', label: 'Duração', value: `${intake.sessionMin} min por treino` },
    place,
    limitations,
    { step: 'sobre', label: 'Sobre você', value: aboutText(intake, year) },
    { step: 'peso', label: 'Peso', value: weightText(intake) },
    food,
  ]
}

// A resposta de uma pergunta em texto curto (a conversa repete a última resposta, como num chat).
export function answerText(step, answers, { year = new Date().getFullYear() } = {}) {
  switch (step) {
    case 'objetivo':
      return label(GOALS, answers.goal)
    case 'experiencia':
      return label(EXPERIENCES, answers.experience)
    case 'dias':
      return `${answers.daysPerWeek} dias por semana`
    case 'tempo':
      return `${answers.sessionMin} min por treino`
    case 'local':
      return labels(SETUPS, answers.setup).join(' · ')
    case 'limitacoes': {
      const list = labels(LIMITATIONS, answers.limitations)
      if (list.length) return list.join(' · ')
      return cleanNote(answers.limitationsNote) ? 'Contei na observação' : 'Nenhuma'
    }
    case 'sobre':
      return aboutText(answers, year)
    case 'peso':
      return weightText(answers)
    case 'alimentacao': {
      const list = labels(FOODS, answers.food)
      return list.length ? list.join(' · ') : 'Prefiro pular'
    }
    default:
      return ''
  }
}

// Primeiras bolhas da conversa (só na primeira pergunta mostrada na visita): oi, quantas perguntas e para quê;
// depois do aceite do convite, o "Pronto" vem antes; quem já respondeu parte, quanto falta.
export function introLines({ name, coach, flash, answers = {} }) {
  const left = remainingSteps(answers)
  if (left > 0 && left < STEPS.length) return [`Que bom que voltou${name ? `, ${name}` : ''}. ${left === 1 ? 'Falta 1 pergunta' : `Faltam ${left} perguntas`}.`]
  const lines = [`São ${STEPS.length} perguntas rápidas${coach ? ` para ${coach} montar o seu treino` : ''}. Leva menos de 2 minutos.`]
  return flash ? [flash, ...lines] : [`Oi${name ? `, ${name}` : ''}!`, ...lines]
}

// ---------- metas sugeridas ----------

// Objetivo da dieta: o da ficha quando é claro; nos outros, a direção do peso desejado (mais de 1 kg).
export function nutritionGoalFor(intake) {
  if (intake.goal === 'perder_gordura') return 'perder'
  if (intake.goal === 'ganhar_massa') return 'ganhar'
  if (intake.targetWeightKg != null && intake.weightKg != null) {
    const diff = intake.targetWeightKg - intake.weightKg
    if (diff <= -1) return 'perder'
    if (diff >= 1) return 'ganhar'
  }
  return 'manter'
}

// Nível de atividade da meta pelos dias de treino (mesmas faixas da tela de metas).
export function activityFor(daysPerWeek) {
  if (!Number.isFinite(daysPerWeek)) return null
  if (daysPerWeek <= 2) return 'leve'
  if (daysPerWeek >= 6) return 'alto'
  return 'moderado'
}

// Metas pela mesma conta da tela de metas. `form` vai direto para buildProfile (targets.js). Fora dos limites
// das regras (ex.: proteína acima de 500 g num peso extremo): { error } e a meta fica para a tela de metas.
export function suggestTargets(intake, { year = new Date().getFullYear() } = {}) {
  const profile = {
    sex: intake.sex,
    birthYear: intake.birthYear,
    heightCm: intake.heightCm,
    activity: activityFor(intake.daysPerWeek),
    goal: nutritionGoalFor(intake),
    targetWeightKg: intake.targetWeightKg ?? null,
  }
  const targets = suggestNutritionTargets({ ...profile, weightKg: intake.weightKg }, { year })
  if (targets.error) return { error: targets.error }
  const form = { ...profile, ...targets }
  const problem = profileProblem(form)
  return problem ? { error: problem } : { form }
}

// ---------- peso do dia ----------

// O peso da ficha entra no histórico (weights/{hoje} + stats/body) só se ainda não houver peso de hoje.
export function shouldRecordWeight(bodyStats, today) {
  if (bodyStats?.last?.date === today) return false
  return !(bodyStats?.recent ?? []).some((entry) => entry.date === today)
}

// ---------- rascunho ----------

const draftKey = (uid) => `${STORAGE_PREFIX}ficha:${uid}`

const DRAFT_KEYS = new Set(INTAKE_KEYS)

export function readDraft(storage, uid) {
  try {
    const raw = storage?.getItem(draftKey(uid))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return Object.fromEntries(Object.entries(parsed).filter(([key]) => DRAFT_KEYS.has(key)))
  } catch {
    return null
  }
}

export function saveDraft(storage, uid, answers) {
  const clean = Object.fromEntries(Object.entries(answers ?? {}).filter(([key, value]) => DRAFT_KEYS.has(key) && value !== undefined))
  try {
    storage?.setItem(draftKey(uid), JSON.stringify(clean))
  } catch {
    // armazenamento cheio ou bloqueado: a conversa segue, só não retoma depois
  }
}

export function clearDraft(storage, uid) {
  try {
    storage?.removeItem(draftKey(uid))
  } catch {
    // nada a fazer
  }
}

// ---------- entrada ----------

// Para onde a conta vai antes de qualquer tela: sem nome, /bem-vindo; conta que acabou de nascer neste
// aparelho (perfil.isNew, só em memória), a ficha uma vez. Conta antiga nunca é levada (o Hoje mostra o card).
export function entryRedirect(profile, pathname) {
  if (!profile?.name) return pathname === '/bem-vindo' ? null : '/bem-vindo'
  if (profile.isNew && pathname !== '/ficha' && pathname !== '/bem-vindo') return '/ficha'
  return null
}
