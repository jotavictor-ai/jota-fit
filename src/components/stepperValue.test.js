import { expect, test } from 'vitest'
import { stepperValue } from './stepperValue'

test('a primeira tentativa fica sem valor ao apagar e aceita cada número digitado dentro dos limites', () => {
  const reps = { min: 0, max: 1000, optional: true }
  expect(['', '1', '12', '', '0', '1.500'].map((text) => stepperValue(text, reps))).toEqual([null, 1, 12, null, null, 1000])
  expect(stepperValue('4', { min: 1, max: 20 })).toBe(4)
  expect(stepperValue('', { min: 1, max: 20 })).toBe(1)
})

test('preserva a leitura de separadores e o incremento numérico de carga e distância nos outros fluxos', () => {
  const weight = { min: 0, max: 600, decimal: true, optional: true }
  expect(stepperValue('12,5', weight)).toBe(12.5)
  expect(stepperValue(12.75, weight)).toBe(12.75)
  expect(stepperValue('1,2,3', weight)).toBeNull()
  expect(stepperValue('1.500', { min: 0, max: 10000 })).toBe(1500)
})
