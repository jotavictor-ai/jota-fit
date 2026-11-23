import { describe, expect, test } from 'vitest'
import { todayFoodReadState } from './today-food-state.js'

describe('dados de alimentação no Hoje', () => {
  test.each([
    [{ data: undefined }, 'loading'],
    [{ data: undefined, fetchStatus: 'paused' }, 'unavailable'],
    [{ data: undefined, isError: true }, 'unavailable'],
    [{ data: null, isError: true }, 'unavailable'],
    [{ data: { unknown: true, waterMl: 250 } }, 'unavailable'],
    [{ data: { unknown: true, waterMl: 250 }, isError: true }, 'unavailable'],
    [{ data: null }, 'ready'],
    [{ data: { waterMl: 0 } }, 'ready'],
    [{ data: { waterMl: 250 }, isError: true }, 'cached'],
  ])('distingue um valor utilizável de uma leitura inconclusiva (%j)', (query, expected) => {
    expect(todayFoodReadState(query)).toBe(expected)
  })
})
