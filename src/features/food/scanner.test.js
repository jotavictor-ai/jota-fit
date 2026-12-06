import { afterEach, expect, test, vi } from 'vitest'
import { startScanner } from './scanner'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function fluxoDeCamera() {
  const track = Object.assign(new EventTarget(), { readyState: 'live' })
  track.stop = vi.fn(() => { track.readyState = 'ended' })
  const stream = Object.assign(new EventTarget(), { getTracks: () => [track] })
  Object.defineProperty(stream, 'active', { get: () => track.readyState === 'live' })
  return { stream, track }
}

function camera(Detector = class { async detect() { return [] } }) {
  vi.useFakeTimers()
  Detector.getSupportedFormats = async () => ['ean_13']
  const { stream, track } = fluxoDeCamera()
  const getUserMedia = vi.fn(async () => stream)
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  vi.stubGlobal('window', { BarcodeDetector: Detector })
  return { video: { srcObject: null, play: vi.fn(async () => {}) }, stop: track.stop, track, stream, getUserMedia }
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

test('pedido encerrado que resolve por último libera só as próprias faixas', async () => {
  const { video, stream, getUserMedia } = camera()
  const anterior = fluxoDeCamera()
  const abertura = new AbortController()
  let entregar
  getUserMedia.mockImplementationOnce(() => new Promise(resolve => { entregar = resolve }))
  const primeira = startScanner(video, vi.fn(), { signal: abertura.signal })
  await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalledOnce())
  abertura.abort()
  const fechar = await startScanner(video, vi.fn())
  entregar(anterior.stream)
  await primeira.catch(erro => expect(erro.name).toBe('AbortError'))
  expect(anterior.track.readyState).toBe('ended')
  expect(video.srcObject).toBe(stream)
  expect(stream.active).toBe(true)
  expect(video.play).toHaveBeenCalledOnce()
  fechar()
  expect(stream.active).toBe(false)
})

test('fechar enquanto play está pendente encerra a faixa imediatamente', async () => {
  const { video, track } = camera()
  const abertura = new AbortController()
  let tocar
  video.play.mockImplementation(() => new Promise(resolve => { tocar = resolve }))
  const iniciando = startScanner(video, vi.fn(), { signal: abertura.signal })
  await vi.waitFor(() => expect(video.play).toHaveBeenCalledOnce())
  abertura.abort()
  expect(track.readyState).toBe('ended')
  expect(video.srcObject).toBeNull()
  tocar()
  await iniciando.catch(erro => expect(erro.name).toBe('AbortError'))
  expect(track.stop).toHaveBeenCalledOnce()
})

test('falha ao tocar a prévia libera a câmera e chega à tela', async () => {
  const { video, track } = camera()
  video.play.mockRejectedValue(new Error('Falha na reprodução'))
  await expect(startScanner(video, vi.fn())).rejects.toThrow('Falha na reprodução')
  expect(track.readyState).toBe('ended')
  expect(video.srcObject).toBeNull()
})

test.each(['ended', 'inactive'])('%s interrompe a leitura uma vez e descarta o resultado atrasado', async (evento) => {
  let entregar
  const { video, track, stream } = camera(class {
    detect() { return new Promise(resolve => { entregar = resolve }) }
  })
  const onCode = vi.fn()
  const onEnded = vi.fn()
  const fechar = await startScanner(video, onCode, { onEnded })
  const origem = evento === 'ended' ? track : stream
  origem.dispatchEvent(new Event(evento))
  origem.dispatchEvent(new Event(evento))
  entregar([{ rawValue: '12345678' }])
  await vi.advanceTimersByTimeAsync(500)
  expect(onEnded).toHaveBeenCalledOnce()
  expect(onCode).not.toHaveBeenCalled()
  expect(video.srcObject).toBeNull()
  fechar()
  expect(track.stop).toHaveBeenCalledOnce()
})
