// Fim do descanso: vibra e toca um bip curto gerado na hora (WebAudio, sem arquivo de áudio).
// O navegador só libera som depois de um toque: `unlockAudio()` roda no toque que começa o descanso
// (e no primeiro toque depois de recarregar a página).
// O bip é agendado no relógio do áudio (toca na hora mesmo com a aba em segundo plano, se o sistema
// deixar); a vibração vem do timer. Se o relógio do áudio parou (tela bloqueada no iPhone), o timer
// cancela o bip atrasado: nada de apitar no meio da série seguinte. Fica em módulo: minimizar a sessão
// não cancela o alarme.

// Voltou bem depois do fim (aba congelada): não vibra nem apita fora de hora.
const LATE_MS = 4000

let context = null
let scheduled = null

function audioContextClass() {
  return globalThis.AudioContext ?? globalThis.webkitAudioContext ?? null
}

// Resolve quando o áudio está liberado (ou quando não dá para liberar).
export function unlockAudio() {
  try {
    const AudioContextClass = audioContextClass()
    if (!AudioContextClass) return Promise.resolve(false)
    if (!context) context = new AudioContextClass()
    if (context.state === 'running') return Promise.resolve(true)
    return context.resume().then(
      () => context?.state === 'running',
      () => false,
    )
  } catch {
    context = null
    return Promise.resolve(false)
  }
}

// Dois bipes de 880 Hz com envelope curto (sem estalo).
function beepAt(startAt) {
  const nodes = []
  for (const offset of [0, 0.24]) {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const at = startAt + offset
    oscillator.type = 'sine'
    oscillator.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.4, at + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.17)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(at)
    oscillator.stop(at + 0.19)
    nodes.push(oscillator)
  }
  return nodes
}

function stopNodes(nodes) {
  for (const node of nodes) {
    try {
      node.stop(0)
      node.disconnect()
    } catch {
      // já tocou
    }
  }
}

function vibrate() {
  try {
    globalThis.navigator?.vibrate?.([220, 120, 220])
  } catch {
    // sem vibração neste aparelho
  }
}

export function cancelAlarm() {
  if (!scheduled) return
  clearTimeout(scheduled.timer)
  stopNodes(scheduled.nodes)
  scheduled = null
}

export function scheduleAlarm(endsAt) {
  cancelAlarm()
  const delay = Math.max(0, endsAt - Date.now())
  let nodes = []
  let audioAt = null
  if (context?.state === 'running') {
    try {
      audioAt = context.currentTime + delay / 1000
      nodes = beepAt(audioAt)
    } catch {
      nodes = []
    }
  }
  const timer = setTimeout(() => {
    scheduled = null
    // O bip agendado já tocou? Se o relógio do áudio ficou parado, ele ainda está no futuro: cancela.
    const played = nodes.length > 0 && context != null && context.currentTime >= audioAt
    if (!played) stopNodes(nodes)
    if (Date.now() - endsAt > LATE_MS) return
    vibrate()
    if (!played && context?.state === 'running') beepAt(context.currentTime + 0.02)
  }, delay)
  scheduled = { timer, nodes, endsAt }
}
