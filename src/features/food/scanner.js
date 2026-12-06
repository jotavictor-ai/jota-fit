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

export async function startScanner(video, onCode) {
  if (!navigator.mediaDevices?.getUserMedia) throw noCamera()
  const formats = await nativeFormats()
  if (formats.length) {
    const detector = new window.BarcodeDetector({ formats })
    const stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS)
    video.srcObject = stream
    await video.play().catch(() => {})
    let stopped = false
    let timer = null
    const stop = () => {
      if (stopped) return
      stopped = true
      clearTimeout(timer)
      stream.getTracks().forEach((track) => track.stop())
      if (video.srcObject === stream) video.srcObject = null
    }
    const tick = async () => {
      if (stopped) return
      try {
        const found = (await detector.detect(video)).find((item) => item.rawValue)
        if (found && !stopped) {
          stop()
          onCode(found.rawValue)
          return
        }
      } catch {
        // quadro ruim: tenta o próximo
      }
      if (!stopped) timer = setTimeout(tick, FRAME_MS)
    }
    tick()
    return stop
  }
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')])
  const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]]])
  const reader = new BrowserMultiFormatReader(hints)
  let done = false
  const controls = await reader.decodeFromConstraints(CONSTRAINTS, video, (result) => {
    if (result && !done) {
      done = true
      onCode(result.getText())
    }
  })
  return () => controls.stop()
}
