// Câmera lendo código de barras. Chrome Android: BarcodeDetector nativo. Sem ele (iPhone, desktop):
// @zxing/browser, carregado só aqui (import dinâmico, fora do pacote inicial). Devolve `stop()`.
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']
const CONSTRAINTS = { video: { facingMode: { ideal: 'environment' } }, audio: false }
const FRAME_MS = 200

function noCamera() {
  return Object.assign(new Error('Sem câmera'), { name: 'NotFoundError' })
}

async function nativeFormats() {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return []
  try {
    const supported = (await window.BarcodeDetector.getSupportedFormats?.()) ?? []
    return FORMATS.filter((format) => supported.includes(format))
  } catch {
    return []
  }
}

export async function startScanner(video, onCode, { signal, onEnded } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) throw noCamera()
  const formats = await nativeFormats()
  const detector = formats.length ? new window.BarcodeDetector({ formats }) : null
  const reader = detector ? null : (await import('./barcode-reader')).createBarcodeReader()
  if (signal?.aborted) throw signal.reason
  const stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS)
  const tracks = stream.getTracks()
  let stopped = false
  let timer
  let controls

  function stop() {
    if (stopped) return
    stopped = true
    signal?.removeEventListener('abort', stop)
    stream.removeEventListener('inactive', ended)
    clearTimeout(timer)
    controls?.stop()
    for (const track of tracks) {
      track.removeEventListener('ended', ended)
      track.stop()
    }
    if (video.srcObject === stream) video.srcObject = null
  }

  function ended() {
    if (stopped) return
    stop()
    onEnded?.()
  }

  function found(code) {
    if (stopped) return
    stop()
    onCode(code)
  }

  async function tick() {
    let result
    try {
      result = (await detector.detect(video)).find(item => item.rawValue)
    } catch {
      // Um quadro ruim não encerra a leitura.
    }
    if (stopped) return
    if (result) found(result.rawValue)
    else timer = setTimeout(tick, FRAME_MS)
  }

  try {
    // A permissão pode chegar depois que outra abertura já assumiu a prévia.
    if (signal?.aborted) throw signal.reason
    signal?.addEventListener('abort', stop)
    stream.addEventListener('inactive', ended)
    for (const track of tracks) track.addEventListener('ended', ended)
    if (!stream.active) throw noCamera()
    video.srcObject = stream
    await video.play()
    if (stopped) return stop
    if (!stream.active) ended()
    else if (detector) tick()
    else {
      // O ZXing lê o vídeo que já está tocando. Só esta abertura gerencia o stream.
      controls = reader.scan(video, result => {
        // O ZXing agenda o próximo quadro depois do callback. Só então stop() pode cancelá-lo.
        if (result) queueMicrotask(() => found(result.getText()))
      })
    }
  } catch (error) {
    stop()
    throw error
  }
  return stop
}
