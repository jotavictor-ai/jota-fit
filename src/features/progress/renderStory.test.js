import { afterEach, expect, test, vi } from 'vitest'
import { renderStory } from './renderStory'

afterEach(() => vi.unstubAllGlobals())

test('um nome longo sem espaços cabe em até três linhas na imagem vertical, inclusive sem fonte ou ícone local', async () => {
  const lines = []
  const ctx = {
    createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, rect() {}, beginPath() {}, fill() {},
    measureText(value) {
      const size = Number(this.font.match(/(\d+)px/)[1])
      return { width: Array.from(value).length * size * 0.6 }
    },
    fillText(value) { if (value.includes('Á')) lines.push({ value, width: this.measureText(value).width }) },
  }
  const blob = new Blob(['png'], { type: 'image/png' })
  const canvas = { getContext: () => ctx, toBlob: (done) => done(blob) }
  vi.stubGlobal('document', { createElement: () => canvas })
  vi.stubGlobal('Image', class { async decode() { throw new Error('Sem o ícone') } })
  const story = { title: 'Á'.repeat(110), label: 'Treino concluído', main: { label: 'Séries feitas', value: '3' }, rows: [], date: '' }
  expect(await renderStory(story)).toBe(blob)
  expect([canvas.width, canvas.height]).toEqual([1080, 1920])
  expect(lines).toHaveLength(3)
  expect(lines.at(-1).value).toMatch(/…$/u)
  expect(lines.every((line) => line.width <= 904)).toBe(true)
})
