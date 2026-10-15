// Metas de alimentação (sem Firebase), testado em targets.test.js. Porte de suggestNutritionTargets da
// Praxis (Mifflin-St Jeor + macros por kg). A tela não mostra nome de fórmula: só os números.
// Documento users/{uid}/nutrition/profile; os limites são os mesmos de firestore.rules.

export const SEXES = [
  { id: 'feminino', label: 'Feminino' },
  { id: 'masculino', label: 'Masculino' },
]

export const ACTIVITIES = [
  { id: 'sedentario', label: 'Sedentário', hint: 'Quase sem exercício', factor: 1.2 },
  { id: 'leve', label: 'Leve', hint: '1 a 3 treinos por semana', factor: 1.375 },
  { id: 'moderado', label: 'Moderado', hint: '3 a 5 treinos por semana', factor: 1.55 },
  { id: 'alto', label: 'Alto', hint: '6 ou 7 treinos por semana', factor: 1.725 },
  { id: 'atleta', label: 'Atleta', hint: 'Treino pesado 2 vezes por dia', factor: 1.9 },
]

export const GOALS = [
  { id: 'perder', label: 'Perder peso' },
  { id: 'manter', label: 'Manter' },
  { id: 'ganhar', label: 'Ganhar massa' },
]

export const LIMITS = {
  birthYear: [1920, 2020],
  heightCm: [100, 250],
  weightKg: [30, 300],
  targetKcal: [800, 8000],
  targetProteinG: [0, 500],
  targetCarbsG: [0, 1000],
  targetFatG: [0, 400],
  targetFiberG: [0, 150],
  targetWaterMl: [0, 10000],
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

function numberOrNull(value) {
  if (value === '' || value == null) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

// Sugestão a partir do perfil. Sem peso ou altura: { error }.
export function suggestNutritionTargets(input = {}, { year = new Date().getFullYear() } = {}) {
  const weight = numberOrNull(input.weightKg)
  const height = numberOrNull(input.heightCm)
  const birthYear = numberOrNull(input.birthYear)
  const sex = input.sex === 'feminino' ? 'feminino' : 'masculino'
  const activity = ACTIVITIES.find((item) => item.id === input.activity) ?? ACTIVITIES[2]
  const goal = GOALS.some((item) => item.id === input.goal) ? input.goal : 'manter'

  if (weight == null || weight <= 0) return { error: 'Informe o peso para calcular.' }
  if (height == null || height <= 0) return { error: 'Informe a altura para calcular.' }

  let age = 30
  if (birthYear != null && birthYear >= LIMITS.birthYear[0] && birthYear <= year) age = clamp(year - birthYear, 14, 100)

  const bmr = 10 * weight + 6.25 * height - 5 * age + (sex === 'feminino' ? -161 : 5)
  const tdee = bmr * activity.factor
  let kcal = tdee
  if (goal === 'perder') kcal = tdee * 0.8
  if (goal === 'ganhar') kcal = tdee * 1.1
  kcal = Math.round(clamp(kcal, 1200, 6000) / 10) * 10

  const proteinPerKg = goal === 'perder' ? 2.0 : goal === 'ganhar' ? 1.8 : 1.7
  const fatPerKg = goal === 'perder' ? 0.8 : 1.0
  const protein = Math.round(weight * proteinPerKg)
  let fat = Math.round(weight * fatPerKg)
  let carbs = Math.round((kcal - protein * 4 - fat * 9) / 4)
  if (carbs < 50) {
    // Pouco carboidrato sobrando: piso de 50 g e a gordura se ajusta.
    carbs = 50
    fat = Math.max(20, Math.round((kcal - protein * 4 - carbs * 4) / 9))
  }
  const fiber = Math.round(clamp((kcal / 1000) * 14, 20, 45))
  // Água: 35 ml por kg, em copos de 250 ml.
  const water = clamp(Math.round((weight * 35) / 250) * 250, 1500, 5000)

  return {
    targetKcal: kcal,
    targetProteinG: protein,
    targetCarbsG: carbs,
    targetFatG: fat,
    targetFiberG: fiber,
    targetWaterMl: water,
  }
}

// kcal que os macros somam (4/4/9), para conferir com a meta de kcal.
export function macroKcal({ targetProteinG = 0, targetCarbsG = 0, targetFatG = 0 }) {
  return Math.round(targetProteinG * 4 + targetCarbsG * 4 + targetFatG * 9)
}

function inLimits(value, [min, max]) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

// Problema do formulário (texto para a tela) ou null.
export function profileProblem(form) {
  if (!GOALS.some((item) => item.id === form.goal)) return 'Escolha o objetivo.'
  if (form.birthYear != null && (!Number.isInteger(form.birthYear) || !inLimits(form.birthYear, LIMITS.birthYear))) {
    return `Ano de nascimento entre ${LIMITS.birthYear[0]} e ${LIMITS.birthYear[1]}.`
  }
  if (form.heightCm != null && !inLimits(form.heightCm, LIMITS.heightCm)) return 'Altura entre 100 e 250 cm.'
  if (form.targetWeightKg != null && !inLimits(form.targetWeightKg, LIMITS.weightKg)) return 'Peso desejado entre 30 e 300 kg.'
  if (!inLimits(form.targetKcal, LIMITS.targetKcal)) return 'Meta de calorias entre 800 e 8.000 kcal.'
  const checks = [
    ['targetProteinG', 'Proteína'],
    ['targetCarbsG', 'Carboidrato'],
    ['targetFatG', 'Gordura'],
    ['targetFiberG', 'Fibra'],
    ['targetWaterMl', 'Água'],
  ]
  for (const [key, label] of checks) {
    if (!inLimits(form[key], LIMITS[key])) return `${label}: até ${new Intl.NumberFormat('pt-BR').format(LIMITS[key][1])}.`
  }
  return null
}

// Documento como as regras aceitam: chaves fechadas, quem definiu assina.
export function buildProfile(form, { uid, name }) {
  const pick = (value, list) => (list.some((item) => item.id === value) ? value : null)
  return {
    sex: pick(form.sex, SEXES),
    birthYear: Number.isInteger(form.birthYear) ? form.birthYear : null,
    heightCm: form.heightCm ?? null,
    activity: pick(form.activity, ACTIVITIES),
    goal: form.goal,
    targetKcal: Math.round(form.targetKcal),
    targetProteinG: Math.round(form.targetProteinG),
    targetCarbsG: Math.round(form.targetCarbsG),
    targetFatG: Math.round(form.targetFatG),
    targetFiberG: Math.round(form.targetFiberG),
    targetWaterMl: Math.round(form.targetWaterMl),
    targetWeightKg: form.targetWeightKg ?? null,
    setBy: uid,
    setByName: name,
  }
}

// "Meta definida por você" / "por João".
export function setByLabel(profile, uid) {
  if (!profile?.setBy) return null
  if (profile.setBy === uid) return 'Meta definida por você'
  const first = String(profile.setByName ?? '').trim().split(/\s+/)[0]
  return first ? `Meta definida por ${first}` : 'Meta definida pelo personal'
}
