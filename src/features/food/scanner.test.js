import { afterEach, expect, test, vi } from 'vitest'
import { startScanner } from './scanner'

afterEach(() => vi.unstubAllGlobals())

function camera(Detector) {
  Detector.getSupportedFormats = async () => ['ean_13']
  const stop = vi.fn()
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }))
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  vi.stubGlobal('window', { BarcodeDetector: Detector })
  return { video: { srcObject: null, play: async () => {} }, stop, getUserMedia }
}

test('falha no detector nativo não deixa a câmera ligada', async () => {
  const { video, stop, getUserMedia } = camera(class {
    constructor() { throw new Error('Detector indisponível') }
  })
  await expect(startScanner(video, vi.fn())).rejects.toThrow('Detector indisponível')
  expect(getUserMedia.mock.calls.length - stop.mock.calls.length).toBe(0)
  expect(video.srcObject).toBeNull()
})

test('primeiro quadro com código encerra a câmera mesmo antes de a tela receber a função de parada', async () => {
  const { video, stop } = camera(class {
    async detect() { return [{ rawValue: '12345678' }] }
  })
  const onCode = vi.fn()
  const encerrar = await startScanner(video, onCode)
  expect(onCode).toHaveBeenCalledWith('12345678')
  expect(stop).toHaveBeenCalledTimes(1)
  expect(video.srcObject).toBeNull()
  encerrar()
  expect(stop).toHaveBeenCalledTimes(1)
})
