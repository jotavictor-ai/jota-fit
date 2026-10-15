// Geometria do caminho de uma trilha (puro, testado em trail.test.js): um nó por linha, descendo na ordem da
// trilha; o nó oscila de leve para os lados, como trilha de jogo, e o texto fica numa coluna fixa à direita.
// Coordenadas em px a partir do canto de cima à esquerda da área do caminho.

export const TRAIL = { row: 116, node: 64, top: 8, left: 36, swing: 40, gap: 16 }

// Centro de cada nó: a sequência esquerda, meio, direita, meio, esquerda... (cosseno, sem quina).
export function trailPoints(count, { row = TRAIL.row, node = TRAIL.node, top = TRAIL.top, left = TRAIL.left, swing = TRAIL.swing } = {}) {
  return Array.from({ length: count }, (_, index) => ({
    x: Math.round((left + (swing * (1 - Math.cos((index * Math.PI) / 2))) / 2) * 10) / 10,
    y: top + node / 2 + index * row,
  }))
}

export function trailHeight(count, { row = TRAIL.row, node = TRAIL.node, top = TRAIL.top } = {}) {
  return count ? top * 2 + node + (count - 1) * row : 0
}

// Onde a coluna de texto começa: depois do ponto mais à direita do caminho.
export function labelLeft({ node = TRAIL.node, left = TRAIL.left, swing = TRAIL.swing, gap = TRAIL.gap } = {}) {
  return left + swing + node / 2 + gap
}

// Trecho entre dois nós: curva em S com as tangentes na vertical.
export function segmentPath(from, to) {
  const half = (to.y - from.y) / 2
  return `M${from.x} ${from.y}C${from.x} ${from.y + half} ${to.x} ${to.y - half} ${to.x} ${to.y}`
}

const DONE = new Set(['conquistada', 'aguardando'])
const OPEN = new Set(['disponivel', 'em_progresso'])

// Cor do trecho: ouro entre duas conquistadas; ouro apagado de uma conquistada até a próxima aberta; o resto neutro.
export function segmentTone(fromState, toState) {
  if (DONE.has(fromState) && DONE.has(toState)) return 'done'
  if (DONE.has(fromState) && OPEN.has(toState)) return 'next'
  return 'idle'
}
