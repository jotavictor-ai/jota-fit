import { describe, expect, test, vi } from 'vitest'
import {
  FotoImagemError,
  bytesDeBase64,
  calcularDimensoes,
  extrairBase64DeDataUrl,
  reduzirImagem,
  validarArquivoFoto,
} from './imagem.js'
import { MAX_FOTO_BYTES, MAX_FOTO_LADO } from './config.js'

describe('calcularDimensoes', () => {
  test('não amplia imagens já menores ou iguais a 1024 px', () => {
    expect(calcularDimensoes(800, 600)).toEqual({ largura: 800, altura: 600 })
    expect(calcularDimensoes(1024, 1024)).toEqual({ largura: 1024, altura: 1024 })
  })

  test('reduz paisagem e retrato mantendo proporção dentro de 1024 px', () => {
    expect(calcularDimensoes(4032, 3024)).toEqual({ largura: 1024, altura: 768 })
    expect(calcularDimensoes(1500, 3000)).toEqual({ largura: 512, altura: 1024 })
    expect(calcularDimensoes(2048, 2048)).toEqual({ largura: MAX_FOTO_LADO, altura: MAX_FOTO_LADO })
  })

  test('rejeita dimensões inválidas', () => {
    expect(() => calcularDimensoes(0, 100)).toThrow(FotoImagemError)
    expect(() => calcularDimensoes(-10, 100)).toThrow(FotoImagemError)
    expect(() => calcularDimensoes(Number.NaN, 100)).toThrow(FotoImagemError)
  })
})

describe('validarArquivoFoto e base64', () => {
  test('aceita imagem válida e recusa tipo inválido, vazio ou acima do teto', () => {
    expect(() => validarArquivoFoto({ type: 'image/jpeg', size: 120_000 })).not.toThrow()
    expect(() => validarArquivoFoto({ type: 'application/pdf', size: 50_000 })).toThrow(FotoImagemError)
    expect(() => validarArquivoFoto({ type: 'image/png', size: 0 })).toThrow(FotoImagemError)
    expect(() => validarArquivoFoto({ type: 'image/jpeg', size: MAX_FOTO_BYTES + 1 })).toThrow(FotoImagemError)
  })

  test('extrai base64 e calcula bytes corretamente', () => {
    const b64 = Buffer.from('foto-teste-jpeg').toString('base64')
    const parsed = extrairBase64DeDataUrl(`data:image/jpeg;base64,${b64}`)
    expect(parsed).toEqual({ mimeType: 'image/jpeg', base64: b64 })
    expect(bytesDeBase64(b64)).toBe(15)
    expect(() => extrairBase64DeDataUrl('data:text/plain;base64,AAAA')).toThrow(FotoImagemError)
  })
})

describe('reduzirImagem', () => {
  test('redimensiona no canvas para JPEG <= 1024 px e libera origem e canvas', async () => {
    const liberar = vi.fn()
    const drawImage = vi.fn()
    const fillRect = vi.fn()
    const b64 = Buffer.from('fake-jpeg-bytes').toString('base64')
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ drawImage, fillRect, fillStyle: '' })),
      toDataURL: vi.fn(() => `data:image/jpeg;base64,${b64}`),
    }

    const res = await reduzirImagem(
      { type: 'image/png', size: 2_500_000 },
      {
        carregarImagem: async () => ({ origem: { tag: 'img' }, largura: 3000, altura: 1500, liberar }),
        criarCanvas: (w, h) => {
          canvas.width = w
          canvas.height = h
          return canvas
        },
      },
    )

    expect(res.largura).toBe(1024)
    expect(res.altura).toBe(512)
    expect(res.mimeType).toBe('image/jpeg')
    expect(res.base64).toBe(b64)
    expect(res.bytes).toBe(15)
    expect(drawImage).toHaveBeenCalledWith({ tag: 'img' }, 0, 0, 1024, 512)
    expect(canvas.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.82)
    expect(liberar).toHaveBeenCalledTimes(1)
    expect(canvas.width).toBe(0)
    expect(canvas.height).toBe(0)
  })

  test('libera recursos mesmo quando a conversão falha', async () => {
    const liberar = vi.fn()
    const canvas = {
      width: 500,
      height: 500,
      getContext: () => ({ drawImage: () => {} }),
      toDataURL: () => {
        throw new Error('canvas falhou')
      },
    }
    await expect(
      reduzirImagem(
        { type: 'image/jpeg', size: 1000 },
        {
          carregarImagem: async () => ({ origem: {}, largura: 500, altura: 500, liberar }),
          criarCanvas: () => canvas,
        },
      ),
    ).rejects.toThrow(FotoImagemError)
    expect(liberar).toHaveBeenCalledTimes(1)
    expect(canvas.width).toBe(0)
    expect(canvas.height).toBe(0)
  })
})
