// Assistência por série (elástico) e altura alcançada na barra explosiva, sem Firebase: testado em assist.test.js.
// Decisão de produto: opções fixas em vez de texto livre. Com o celular na mão, entre uma série e outra, um toque
// numa opção é mais rápido que digitar, e só valor fixo dá para comparar entre sessões (texto livre vira "medio",
// "médio", "elastico médio"...). Combinação de elásticos = marcar mais de um (médio + fino).
// Na série: `assist` = lista de chaves do mais forte para o mais fino (ausente = sem elástico);
// `height` = uma chave de HEIGHTS (ausente = não anotou).

export const ASSIST_BANDS = [
  { key: 'thin', label: 'Fino', load: 1 },
  { key: 'medium', label: 'Médio', load: 2 },
  { key: 'strong', label: 'Forte', load: 3 },
  { key: 'xstrong', label: 'Extra forte', load: 4 },
]

// Do mais baixo ao mais alto que a barra chega no corpo (a transição é a virada do muscle-up).
export const HEIGHTS = [
  { key: 'chest', label: 'Peito' },
  { key: 'navel', label: 'Umbigo' },
  { key: 'waist', label: 'Cintura' },
  { key: 'transition', label: 'Transição' },
]

export const ASSIST_MAX_BANDS = 3

const BAND = new Map(ASSIST_BANDS.map((band) => [band.key, band]))
const HEIGHT = new Map(HEIGHTS.map((height) => [height.key, height]))

// Elástico só faz sentido em exercício de peso corporal registrado por repetição ou tempo.
export function allowsAssist(tracking) {
  return tracking === 'reps' || tracking === 'duration'
}

// Altura só na barra explosiva (e na puxada explosiva para muscle-up).
export function allowsHeight(exerciseId) {
  return typeof exerciseId === 'string' && exerciseId.includes('explosiva')
}

// Lista limpa: só chaves conhecidas, sem repetição, do mais forte para o mais fino, no máximo 3. Vazia = null.
export function cleanAssist(value) {
  if (!Array.isArray(value)) return null
  const keys = [...new Set(value.filter((key) => BAND.has(key)))]
  keys.sort((a, b) => BAND.get(b).load - BAND.get(a).load)
  const out = keys.slice(0, ASSIST_MAX_BANDS)
  return out.length ? out : null
}

export function cleanHeight(value) {
  return HEIGHT.has(value) ? value : null
}

// Copia assistência e altura válidas de `source` para `target` (para gravar, pré-preencher e compactar).
export function copyAssist(source, target) {
  const assist = cleanAssist(source?.assist)
  if (assist) target.assist = assist
  const height = cleanHeight(source?.height)
  if (height) target.height = height
  return target
}

// Quanto o elástico ajuda (soma dos elásticos); 0 = sem elástico.
export function assistLoad(set) {
  return (cleanAssist(set?.assist) ?? []).reduce((sum, key) => sum + BAND.get(key).load, 0)
}

// "médio + fino", "extra forte"; sem elástico: ''.
export function assistLabel(assist) {
  const keys = cleanAssist(assist)
  if (!keys) return ''
  return keys.map((key) => BAND.get(key).label.toLowerCase()).join(' + ')
}

export function heightLabel(height) {
  return HEIGHT.get(height)?.label.toLowerCase() ?? ''
}

// Texto curto da série: "médio + fino, cintura"; nada anotado: ''.
export function assistText(set) {
  return [assistLabel(set?.assist), heightLabel(set?.height)].filter(Boolean).join(', ')
}

// Liga/desliga um elástico na combinação (para os botões do editor).
export function toggleBand(assist, key) {
  const current = cleanAssist(assist) ?? []
  if (current.includes(key)) return cleanAssist(current.filter((item) => item !== key))
  if (current.length >= ASSIST_MAX_BANDS) return cleanAssist(current)
  return cleanAssist([...current, key])
}

// ---------- recorde com elástico ----------
// Progresso no exercício assistido = fazer o mesmo (ou mais) com menos ajuda. A marca é uma fronteira:
// { assistLoad: melhor resultado } ("0" = sem elástico). Série assistida é recorde quando nenhuma série de
// antes, com a mesma ajuda ou menos, chegou ao mesmo resultado. Mais repetição com mais elástico não conta.
// Resultado = repetições (registro por reps) ou segundos (registro por tempo).

export function assistValue(set) {
  if (typeof set?.reps === 'number' && set.reps > 0) return set.reps
  if (typeof set?.durationSec === 'number' && set.durationSec > 0) return set.durationSec
  return 0
}

// Fronteira das séries que contam (fora aquecimento). Só existe se alguma delas teve elástico: exercício sem
// elástico continua com a marca de sempre, sem campo novo.
export function assistFrontier(sets) {
  const counted = (sets ?? []).filter((set) => set.type !== 'warmup' && set.done !== false && assistValue(set) > 0)
  if (!counted.some((set) => assistLoad(set) > 0)) return null
  const frontier = {}
  for (const set of counted) {
    const key = String(assistLoad(set))
    frontier[key] = Math.max(frontier[key] ?? 0, assistValue(set))
  }
  return frontier
}

export function mergeFrontier(a, b) {
  if (!a && !b) return null
  const out = { ...(a ?? {}) }
  for (const [key, value] of Object.entries(b ?? {})) out[key] = Math.max(out[key] ?? 0, value)
  return out
}

// Melhor resultado com essa ajuda ou menos (0 = nunca chegou lá).
export function frontierBest(frontier, load) {
  let best = 0
  for (const [key, value] of Object.entries(frontier ?? {})) {
    if (Number(key) <= load && value > best) best = value
  }
  return best
}

// Elástico da Praxis (band_level) para o Jota Fit.
const PRAXIS_BANDS = { light: 'thin', medium: 'medium', heavy: 'strong', extra_heavy: 'xstrong' }

export function assistFromPraxis(bandLevel) {
  const key = PRAXIS_BANDS[bandLevel]
  return key ? [key] : null
}
