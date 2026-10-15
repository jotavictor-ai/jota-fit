import { describe, expect, test } from 'vitest'
import { TRAIL, labelLeft, segmentPath, segmentTone, trailHeight, trailPoints } from './trail.js'

describe('caminho da trilha', () => {
  test('um nó por linha, oscilando esquerda, meio, direita, meio, esquerda', () => {
    const points = trailPoints(5)
    expect(points.map((point) => point.x)).toEqual([36, 56, 76, 56, 36])
    expect(points.map((point) => point.y)).toEqual([40, 156, 272, 388, 504])
    expect(trailPoints(0)).toEqual([])
  })

  test('altura cabe o primeiro e o último nó; o texto começa depois do ponto mais à direita', () => {
    expect(trailHeight(1)).toBe(TRAIL.node + 2 * TRAIL.top)
    expect(trailHeight(11)).toBe(80 + 10 * 116)
    expect(trailHeight(0)).toBe(0)
    expect(labelLeft()).toBe(36 + 40 + 32 + 16)
    // Nenhum nó invade a coluna do texto.
    for (const point of trailPoints(12)) expect(point.x + TRAIL.node / 2).toBeLessThan(labelLeft())
  })

  test('trecho em S com as tangentes na vertical', () => {
    expect(segmentPath({ x: 36, y: 40 }, { x: 56, y: 156 })).toBe('M36 40C36 98 56 98 56 156')
  })

  test('cor do trecho pelo estado das pontas', () => {
    expect(segmentTone('conquistada', 'aguardando')).toBe('done')
    expect(segmentTone('conquistada', 'disponivel')).toBe('next')
    expect(segmentTone('aguardando', 'em_progresso')).toBe('next')
    expect(segmentTone('conquistada', 'bloqueada')).toBe('idle')
    expect(segmentTone('disponivel', 'conquistada')).toBe('idle')
  })
})
