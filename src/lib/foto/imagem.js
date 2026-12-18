// Redução da foto no aparelho antes da análise (<= 1024 px, JPEG).
// A imagem vive só em memória e nunca é salva no Firestore, Storage ou localStorage.
import { FOTO_JPEG_QUALIDADE, MAX_FOTO_BYTES, MAX_FOTO_LADO } from './config.js'

export class FotoImagemError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'FotoImagemError'
    this.code = code
  }
}

export function validarArquivoFoto(file) {
  if (!file || typeof file !== 'object') {
    throw new FotoImagemError('foto/arquivo-invalido', 'Escolha uma foto do seu prato para continuar.')
  }
  const type = typeof file.type === 'string' ? file.type.toLowerCase() : ''
  if (!type.startsWith('image/')) {
    throw new FotoImagemError('foto/arquivo-invalido', 'Esse arquivo não é uma imagem. Escolha uma foto JPG, PNG ou WebP.')
  }
  const size = Number(file.size)
  if (!Number.isFinite(size) || size <= 0) {
    throw new FotoImagemError('foto/arquivo-invalido', 'A imagem está vazia. Tente escolher outra foto.')
  }
  if (size > MAX_FOTO_BYTES) {
    throw new FotoImagemError('foto/muito-grande', 'A foto passou de 20 MB. Escolha uma imagem menor.')
  }
}

export function calcularDimensoes(largura, altura, maxLado = MAX_FOTO_LADO) {
  const w = Number(largura)
  const h = Number(altura)
  const limite = Number(maxLado)
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    throw new FotoImagemError('foto/leitura-falhou', 'Não consegui ler as dimensões da imagem.')
  }
  if (!Number.isFinite(limite) || limite < 1) {
    throw new FotoImagemError('foto/leitura-falhou', 'Limite de redução inválido.')
  }
  const maior = Math.max(w, h)
  if (maior <= limite) {
    return { largura: Math.round(w), altura: Math.round(h) }
  }
  const escala = limite / maior
  return {
    largura: Math.max(1, Math.round(w * escala)),
    altura: Math.max(1, Math.round(h * escala)),
  }
}

export function extrairBase64DeDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') {
    throw new FotoImagemError('foto/leitura-falhou', 'Não consegui preparar a foto para análise.')
  }
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i)
  if (!match || !match[2]) {
    throw new FotoImagemError('foto/leitura-falhou', 'A foto preparada ficou incompleta. Tente de novo.')
  }
  return { mimeType: match[1].toLowerCase(), base64: match[2] }
}

export function bytesDeBase64(base64) {
  if (typeof base64 !== 'string' || !base64.length) return 0
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding)
}

function carregarImagemNoNavegador(file) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof URL?.createObjectURL !== 'function') {
      reject(new FotoImagemError('foto/leitura-falhou', 'Seu navegador não suportou ler essa foto.'))
      return
    }
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      const largura = img.naturalWidth || img.width
      const altura = img.naturalHeight || img.height
      resolve({
        origem: img,
        largura,
        altura,
        liberar: () => URL.revokeObjectURL(url),
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new FotoImagemError('foto/leitura-falhou', 'Não consegui abrir essa imagem. Tente tirar outra foto.'))
    }
    img.src = url
  })
}

function criarCanvasNoNavegador(largura, altura) {
  if (typeof document === 'undefined') {
    throw new FotoImagemError('foto/leitura-falhou', 'Canvas indisponível neste ambiente.')
  }
  const canvas = document.createElement('canvas')
  canvas.width = largura
  canvas.height = altura
  return canvas
}

// Reduz a foto no aparelho para JPEG com lado máximo de 1024 px.
// Retorna dados somente em memória; nenhuma cópia é persistida.
export async function reduzirImagem(
  file,
  {
    maxLado = MAX_FOTO_LADO,
    qualidade = FOTO_JPEG_QUALIDADE,
    carregarImagem = carregarImagemNoNavegador,
    criarCanvas = criarCanvasNoNavegador,
  } = {},
) {
  validarArquivoFoto(file)
  const carregada = await carregarImagem(file)
  let canvas = null
  try {
    const { largura, altura } = calcularDimensoes(carregada.largura, carregada.altura, maxLado)
    canvas = criarCanvas(largura, altura)
    const ctx = canvas?.getContext?.('2d')
    if (!ctx) {
      throw new FotoImagemError('foto/leitura-falhou', 'Não consegui preparar a foto neste aparelho.')
    }
    if (typeof ctx.fillRect === 'function') {
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, largura, altura)
    }
    ctx.drawImage(carregada.origem, 0, 0, largura, altura)
    const dataUrl = canvas.toDataURL('image/jpeg', qualidade)
    const { base64, mimeType } = extrairBase64DeDataUrl(dataUrl)
    return {
      base64,
      mimeType,
      largura,
      altura,
      bytes: bytesDeBase64(base64),
      dataUrl,
    }
  } catch (error) {
    if (error instanceof FotoImagemError) throw error
    throw new FotoImagemError('foto/leitura-falhou', 'Não consegui reduzir a foto. Tente outra imagem.')
  } finally {
    carregada?.liberar?.()
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
  }
}
