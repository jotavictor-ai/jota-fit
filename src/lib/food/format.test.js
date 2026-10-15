import { describe, expect, test } from 'vitest'
import { formatGrams, formatKcal, formatMl, formatWater, macroLine } from './format.js'

describe('números da alimentação', () => {
  test('kcal inteiras com milhar; gramas com no máximo 1 casa', () => {
    expect(formatKcal(1240.6)).toBe('1.241')
    expect(formatKcal(null)).toBe('0')
    expect(formatGrams(12.64)).toBe('12,6')
    expect(formatGrams(10)).toBe('10')
    expect(formatGrams(0.05)).toBe('0,1')
  })

  test('água em ml e em litros', () => {
    expect(formatMl(1250)).toBe('1.250')
    expect(formatWater(750)).toBe('750 ml')
    expect(formatWater(1250)).toBe('1,25 L')
    expect(formatWater(2000)).toBe('2 L')
  })

  test('macros numa linha', () => {
    expect(macroLine({ proteinG: 12.6, carbsG: 1.2, fatG: 10 })).toBe('P 12,6 · C 1,2 · G 10 g')
  })
})
