import { describe, expect, test } from 'vitest'
import { buildProfile, macroKcal, profileProblem, setByLabel, suggestNutritionTargets } from './targets.js'

const YEAR = { year: 2026 }

describe('sugestão de metas por perfil (porte de suggestNutritionTargets)', () => {
  test('homem, 30 anos, 80 kg, 180 cm, moderado, manter', () => {
    const result = suggestNutritionTargets({ sex: 'masculino', birthYear: 1996, heightCm: 180, weightKg: 80, activity: 'moderado', goal: 'manter' }, YEAR)
    // BMR 1780, gasto 2759 → 2760 kcal; proteína 1,7 g/kg; gordura 1 g/kg; resto em carboidrato.
    expect(result).toEqual({ targetKcal: 2760, targetProteinG: 136, targetCarbsG: 374, targetFatG: 80, targetFiberG: 39, targetWaterMl: 2750 })
    expect(Math.abs(macroKcal(result) - result.targetKcal)).toBeLessThan(10)
  })

  test('mulher perdendo peso: 20% abaixo do gasto, mais proteína e menos gordura por kg', () => {
    const result = suggestNutritionTargets({ sex: 'feminino', birthYear: 1990, heightCm: 165, weightKg: 70, activity: 'leve', goal: 'perder' }, YEAR)
    // BMR 10*70 + 6,25*165 − 5*36 − 161 = 1390,25; ×1,375 = 1911,6; ×0,8 = 1529 → 1530.
    expect(result.targetKcal).toBe(1530)
    expect(result.targetProteinG).toBe(140)
    expect(result.targetFatG).toBe(56)
    expect(result.targetCarbsG).toBe(117)
  })

  test('ganhar: 10% acima do gasto', () => {
    const keep = suggestNutritionTargets({ sex: 'masculino', birthYear: 1996, heightCm: 180, weightKg: 80, activity: 'moderado', goal: 'manter' }, YEAR)
    const gain = suggestNutritionTargets({ sex: 'masculino', birthYear: 1996, heightCm: 180, weightKg: 80, activity: 'moderado', goal: 'ganhar' }, YEAR)
    expect(gain.targetKcal).toBe(Math.round((2759 * 1.1) / 10) * 10)
    expect(gain.targetKcal).toBeGreaterThan(keep.targetKcal)
  })

  test('carboidrato tem piso de 50 g e a gordura se ajusta', () => {
    const result = suggestNutritionTargets({ sex: 'feminino', birthYear: 1950, heightCm: 150, weightKg: 140, activity: 'sedentario', goal: 'perder' }, YEAR)
    expect(result.targetCarbsG).toBe(50)
    expect(result.targetFatG).toBeGreaterThanOrEqual(20)
  })

  test('sem peso ou altura não calcula', () => {
    expect(suggestNutritionTargets({ heightCm: 180 }, YEAR)).toEqual({ error: 'Informe o peso para calcular.' })
    expect(suggestNutritionTargets({ weightKg: 80 }, YEAR)).toEqual({ error: 'Informe a altura para calcular.' })
  })

  test('sem ano de nascimento usa 30 anos; idade fica entre 14 e 100', () => {
    const base = { sex: 'masculino', heightCm: 180, weightKg: 80, activity: 'moderado', goal: 'manter' }
    expect(suggestNutritionTargets(base, YEAR)).toEqual(suggestNutritionTargets({ ...base, birthYear: 1996 }, YEAR))
    expect(suggestNutritionTargets({ ...base, birthYear: 2020 }, YEAR)).toEqual(suggestNutritionTargets({ ...base, birthYear: 2012 }, YEAR))
  })

  test('água em copos de 250 ml, entre 1,5 e 5 litros', () => {
    const water = (weightKg) => suggestNutritionTargets({ heightCm: 170, weightKg }, YEAR).targetWaterMl
    expect(water(80) % 250).toBe(0)
    expect(water(35)).toBe(1500)
    expect(water(200)).toBe(5000)
  })
})

describe('perfil gravado', () => {
  const form = { sex: 'feminino', birthYear: 1995, heightCm: 165, activity: 'moderado', goal: 'perder', targetKcal: 1800.4, targetProteinG: 130, targetCarbsG: 180, targetFatG: 55, targetFiberG: 25, targetWaterMl: 2500, targetWeightKg: 60 }

  test('chaves fechadas e assinatura de quem definiu', () => {
    expect(buildProfile(form, { uid: 'joao', name: 'João Victor' })).toEqual({ ...form, targetKcal: 1800, setBy: 'joao', setByName: 'João Victor' })
    expect(buildProfile({ ...form, sex: 'x', activity: undefined, birthYear: 1995.5 }, { uid: 'a', name: 'A' })).toMatchObject({ sex: null, activity: null, birthYear: null })
  })

  test('validação com os mesmos limites das regras', () => {
    expect(profileProblem(form)).toBeNull()
    expect(profileProblem({ ...form, goal: null })).toMatch(/objetivo/)
    expect(profileProblem({ ...form, targetKcal: 500 })).toMatch(/calorias/)
    expect(profileProblem({ ...form, targetWaterMl: 20000 })).toMatch(/Água/)
    expect(profileProblem({ ...form, heightCm: 300 })).toMatch(/Altura/)
    expect(profileProblem({ ...form, birthYear: 1800 })).toMatch(/nascimento/)
  })

  test('quem definiu a meta', () => {
    expect(setByLabel({ setBy: 'joao', setByName: 'João Victor' }, 'ana')).toBe('Meta definida por João')
    expect(setByLabel({ setBy: 'ana', setByName: 'Ana' }, 'ana')).toBe('Meta definida por você')
    expect(setByLabel(null, 'ana')).toBeNull()
  })
})
