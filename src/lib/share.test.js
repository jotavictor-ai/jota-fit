import { describe, expect, test, vi } from 'vitest'
import { copyText, shareOrCopy } from './share.js'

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
