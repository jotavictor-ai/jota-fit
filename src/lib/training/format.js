// Números do treino em pt-BR (sem Firebase), testados em format.test.js.
import { formatDistance, formatNumber, formatSeconds } from '../program/model.js'
import { assistLabel, assistText } from './assist.js'

const GROUPED = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const ONE_DECIMAL = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

// "8.240 kg" (volume) — sem casa decimal acima de 100 kg.
export function formatVolume(kg) {
  const value = kg ?? 0
  return `${value >= 100 ? GROUPED.format(Math.round(value)) : GROUPED.format(value)} kg`
}

// "52 min", "1 h 05 min", "45 s"; sem duração: "—".
export function formatDuration(totalSec) {
  if (totalSec == null) return '—'
  const seconds = Math.max(0, Math.round(totalSec))
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`
}

// Cronômetro da sessão: "12:34", "1:02:03".
export function formatClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const mm = hours ? String(minutes).padStart(2, '0') : String(minutes)
  return `${hours ? `${hours}:` : ''}${mm}:${String(seconds).padStart(2, '0')}`
}

// Valor principal de uma série, separado da unidade (o número vai em fonte display).
// weight_reps: "40" kg × "10" | reps: "12" reps | duration: "45 s" | distance: "1,5 km"
export function setParts(set, tracking) {
  if (!set) return []
  if (tracking === 'duration') return [{ value: formatSeconds(set.durationSec ?? 0), unit: '' }]
  if (tracking === 'distance') {
    const parts = [{ value: formatDistance(set.distanceM ?? 0), unit: '' }]
    if (set.durationSec) parts.push({ value: formatSeconds(set.durationSec), unit: '', joiner: 'em' })
    return parts
  }
  const reps = { value: formatNumber(set.reps ?? 0), unit: set.reps === 1 ? 'rep' : 'reps' }
  if (tracking === 'reps' || !(set.weightKg > 0)) return [reps]
  return [
    { value: formatNumber(set.weightKg), unit: 'kg' },
    { value: formatNumber(set.reps ?? 0), unit: '', joiner: '×' },
  ]
}

// Uma linha só: "40 kg × 10", "12 reps", "45 s", "1,5 km em 8 min", "3 reps (médio + fino, cintura)".
// Elástico e altura entre parênteses: nas listas as séries já são separadas por "·".
export function formatSet(set, tracking) {
  const values = setParts(set, tracking)
    .map((part, index) => `${index && part.joiner ? `${part.joiner} ` : ''}${part.value}${part.unit ? ` ${part.unit}` : ''}`)
    .join(' ')
  const extra = assistText(set)
  return extra ? `${values} (${extra})` : values
}

// Número gigante da última vez: a grandeza principal do registro.
export function headline(set, tracking) {
  if (!set) return null
  if (tracking === 'duration') return { value: formatSeconds(set.durationSec ?? 0), unit: '' }
  if (tracking === 'distance') return { value: formatDistance(set.distanceM ?? 0), unit: '' }
  if (tracking === 'reps' || !(set.weightKg > 0)) return { value: formatNumber(set.reps ?? 0), unit: set.reps === 1 ? 'rep' : 'reps' }
  return { value: formatNumber(set.weightKg), unit: 'kg' }
}

const sign = (value) => (value > 0 ? '+' : value < 0 ? '−' : '')

// Selo de evolução: "+2,5 kg", "−1 rep", "+15 s", "+200 m".
export function formatDelta(delta, key) {
  const abs = Math.abs(delta)
  if (key === 'topDurationSec') return `${sign(delta)}${formatSeconds(abs)}`
  if (key === 'topDistanceM') return `${sign(delta)}${formatDistance(abs)}`
  if (key === 'topReps') return `${sign(delta)}${formatNumber(abs)} ${abs === 1 ? 'rep' : 'reps'}`
  return `${sign(delta)}${formatNumber(abs)} kg`
}

export function formatPercent(pct) {
  if (pct == null) return ''
  return `${sign(pct)}${ONE_DECIMAL.format(Math.abs(pct))}%`
}

// Recorde em texto: "45 kg", "11 reps com 40 kg", "56,3 kg", "1.520 kg", "1 min 15 s", "5,2 km".
export function formatRecordValue(record) {
  const band = assistLabel(record.assist)
  switch (record.kind) {
    case 'weight':
      return `${formatNumber(record.value)} kg`
    case 'reps':
      if (band) return `${record.value} reps com elástico ${band}`
      return record.weightKg > 0 ? `${record.value} reps com ${formatNumber(record.weightKg)} kg` : `${record.value} reps`
    case 'e1rm':
      return `${ONE_DECIMAL.format(record.value)} kg`
    case 'volume':
      return formatVolume(record.value)
    case 'duration':
      return band ? `${formatSeconds(record.value)} com elástico ${band}` : formatSeconds(record.value)
    case 'distance':
      return formatDistance(record.value)
    default:
      return String(record.value)
  }
}

export function formatRecordBefore(record) {
  if (!(record.before > 0)) return null
  // A marca de antes pode ter sido com outro elástico (o mesmo ou menos): só o número.
  return formatRecordValue({ ...record, value: record.before, assist: null })
}
