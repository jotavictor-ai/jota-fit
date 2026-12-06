import { describe, expect, test, vi } from 'vitest'
import { copyText, shareOrCopy, shareableFile } from './share.js'

const payload = { title: 'Convite', text: 'Treine comigo', url: 'https://x/convite/abc' }

describe('shareOrCopy', () => {
  test('usa navigator.share quando existe', async () => {
    const nav = { share: vi.fn(async () => {}), clipboard: { writeText: vi.fn() } }
    expect(await shareOrCopy(payload, nav)).toBe('shared')
    expect(nav.share).toHaveBeenCalledWith(payload)
    expect(nav.clipboard.writeText).not.toHaveBeenCalled()
  })

  test('sem share, copia o link', async () => {
    const nav = { clipboard: { writeText: vi.fn(async () => {}) } }
    expect(await shareOrCopy(payload, nav)).toBe('copied')
    expect(nav.clipboard.writeText).toHaveBeenCalledWith(payload.url)
  })

  test('pessoa fechou a folha: não copia nem mostra erro', async () => {
    const abort = Object.assign(new Error('x'), { name: 'AbortError' })
    const nav = { share: vi.fn(async () => Promise.reject(abort)), clipboard: { writeText: vi.fn() } }
    expect(await shareOrCopy(payload, nav)).toBe('cancelled')
    expect(nav.clipboard.writeText).not.toHaveBeenCalled()
  })

  test('share falhou por outro motivo: cai para copiar', async () => {
    const nav = { share: vi.fn(async () => Promise.reject(new Error('x'))), clipboard: { writeText: vi.fn(async () => {}) } }
    expect(await shareOrCopy(payload, nav)).toBe('copied')
  })
})

test('copyText sem permissão de área de transferência', async () => {
  expect(await copyText('a', { clipboard: { writeText: async () => Promise.reject(new Error('x')) } })).toBe('failed')
  expect(await copyText('a', {})).toBe('failed')
})

test('prepara o próprio PNG apenas se o navegador aceita compartilhar esse arquivo', () => {
  const blob = new Blob(['imagem'], { type: 'image/png' })
  const canShare = vi.fn(() => true)
  const file = shareableFile(blob, 'jota-fit.png', { share: vi.fn(), canShare })
  expect(canShare).toHaveBeenCalledWith({ files: [file] })
  expect(file).toBeInstanceOf(File)
  expect(file.name).toBe('jota-fit.png')
  expect(file.type).toBe('image/png')
  expect(file.size).toBe(blob.size)
})

test('sem suporte a arquivos ou com recusa da API, mantém a alternativa de download', () => {
  const blob = new Blob([], { type: 'image/png' })
  for (const nav of [{}, { share() {} }, { share() {}, canShare: () => false }, { share() {}, canShare() { throw new Error() } }]) {
    expect(shareableFile(blob, 'treino.png', nav)).toBeNull()
  }
})
