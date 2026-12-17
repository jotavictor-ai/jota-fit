// Agregação pura da coleção anônima explorerStats para o painel do João.
// Sem Firebase, sem React: testado diretamente em src/lib/explorer/stats.test.js.
import { GROUP_NAMES, MUSCLE_LABELS } from '@/lib/catalog/muscles'
import { addDays, formatDayMonth, isDateKey, isoWeekKey, localDateKey, weekStart } from '@/lib/training/dates'

export const PANEL_PERIODS = [
  { id: '7d', label: '7 dias', title: 'Últimos 7 dias' },
  { id: '30d', label: '30 dias', title: 'Últimos 30 dias' },
  { id: '8w', label: '8 semanas', title: 'Por semana (8 semanas)' },
]

const VALID_EVENTS = new Set(['visita', 'clique', 'teste', 'conta'])

const CHANNEL_ORDER = {
  google: 0,
  instagram: 1,
  qr: 2,
  direto: 3,
  outro: 4,
}

const CHANNEL_LABELS = {
  google: 'Google',
  instagram: 'Instagram',
  qr: 'QR Code',
  direto: 'Direto',
  outro: 'Outro',
}

const QR_CAMPAIGN_LABELS = {
  apice: 'QR da Ápice',
}

const STATIC_PAGES = {
  inicio: { label: 'Início do mapa', kind: 'Página' },
  hub: { label: 'Escada da parada de mão', kind: 'Escada' },
  teste: { label: 'Teste de 1 minuto', kind: 'Teste' },
  sobre: { label: 'Sobre o mapa', kind: 'Página' },
  'nao-encontrado': { label: 'Página não encontrada', kind: 'Sistema' },
}

const KNOWN_HUBS = {
  'parada-de-mao': 'Escada da parada de mão',
  'primeira-parada-de-mao': 'Escada da parada de mão',
  'muscle-up': 'Escada do muscle up',
  'primeira-barra': 'Escada da primeira barra',
  barra: 'Escada da barra fixa',
}

const ARTICLES = new Set(['o', 'a', 'os', 'as'])

const INT_FMT = new Intl.NumberFormat('pt-BR')
const PCT_FMT = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

export function formatInt(value) {
  return INT_FMT.format(Math.round(Number(value) || 0))
}

export function formatPct(ratio) {
  if (ratio == null || !Number.isFinite(ratio)) return '-'
  return `${PCT_FMT.format(ratio * 100)}%`
}

export function formatShortDateNumeric(dateKey) {
  if (!isDateKey(dateKey)) return ''
  return `${dateKey.slice(8, 10)}/${dateKey.slice(5, 7)}`
}

export function formatRangeCaption(start, end) {
  if (!isDateKey(start) || !isDateKey(end)) return ''
  return `${formatDayMonth(start)} a ${formatDayMonth(end)}`
}

export function fortalezaToday(at = Date.now()) {
  return localDateKey(at, 'America/Fortaleza')
}

export function slugify(text) {
  if (typeof text !== 'string') return ''
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function slugifyWithoutArticles(text) {
  const full = slugify(text)
  if (!full) return ''
  return full
    .split('-')
    .filter((token) => !ARTICLES.has(token))
    .join('-')
}

export function humanizeSlug(slug) {
  if (typeof slug !== 'string' || !slug) return ''
  const words = slug.replace(/-/g, ' ').trim()
  if (!words) return ''
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function buildCatalogPageIndex(catalog) {
  const skillBySlug = new Map()
  const trackBySlug = new Map()
  const muscleBySlug = new Map()

  const put = (map, key, value, overwrite = false) => {
    if (!key || !value) return
    if (overwrite || !map.has(key)) map.set(key, value)
  }

  for (const name of GROUP_NAMES) {
    put(muscleBySlug, slugify(name), name, true)
  }
  for (const [key, label] of Object.entries(MUSCLE_LABELS)) {
    put(muscleBySlug, slugify(key), label)
    put(muscleBySlug, slugify(label), label)
  }
  put(muscleBySlug, 'dorsal', 'Dorsal')

  for (const track of catalog?.tracks ?? []) {
    put(trackBySlug, track.id, track.name, true)
    put(trackBySlug, slugify(track.name), track.name, true)
    put(trackBySlug, slugifyWithoutArticles(track.name), track.name)
  }

  for (const skill of catalog?.skills ?? []) {
    put(skillBySlug, skill.id, skill.name, true)
    put(skillBySlug, slugify(skill.name), skill.name, true)
    put(skillBySlug, slugifyWithoutArticles(skill.name), skill.name)
    if (skill.communityName) {
      put(skillBySlug, slugify(skill.communityName), skill.name)
    }
  }

  return { skillBySlug, trackBySlug, muscleBySlug }
}

export function resolvePageInfo(pageKey, pageIndex = null) {
  const key = typeof pageKey === 'string' ? pageKey.trim() : ''
  if (!key) return { label: 'Página desconhecida', kind: 'Página' }
  if (STATIC_PAGES[key]) return STATIC_PAGES[key]

  if (key.startsWith('hub-')) {
    const slug = key.slice(4)
    if (KNOWN_HUBS[slug]) return { label: KNOWN_HUBS[slug], kind: 'Escada' }
    const fromSkill = pageIndex?.skillBySlug?.get(slug) ?? pageIndex?.skillBySlug?.get(slugifyWithoutArticles(slug))
    return { label: `Escada: ${fromSkill ?? humanizeSlug(slug)}`, kind: 'Escada' }
  }

  if (key.startsWith('skill-')) {
    const slug = key.slice(6)
    const name = pageIndex?.skillBySlug?.get(slug)
      ?? pageIndex?.skillBySlug?.get(slugifyWithoutArticles(slug))
      ?? humanizeSlug(slug)
    return { label: name, kind: 'Skill' }
  }

  if (key.startsWith('trilha-')) {
    const slug = key.slice(7)
    const name = pageIndex?.trackBySlug?.get(slug)
      ?? pageIndex?.trackBySlug?.get(slugifyWithoutArticles(slug))
      ?? humanizeSlug(slug)
    return { label: name, kind: 'Trilha' }
  }

  if (key.startsWith('musculo-')) {
    const slug = key.slice(8)
    const name = pageIndex?.muscleBySlug?.get(slug) ?? humanizeSlug(slug)
    return { label: name, kind: 'Músculo' }
  }

  return { label: humanizeSlug(key), kind: 'Página' }
}

export function resolveOriginInfo(channel, campaign) {
  const cleanChannel = typeof channel === 'string' ? channel.trim().toLowerCase() : 'outro'
  const cleanCampaign = cleanChannel === 'qr' && typeof campaign === 'string' && campaign.trim()
    ? campaign.trim().toLowerCase()
    : null

  if (cleanChannel === 'qr' && cleanCampaign) {
    return {
      key: `qr:${cleanCampaign}`,
      channel: 'qr',
      campaign: cleanCampaign,
      label: QR_CAMPAIGN_LABELS[cleanCampaign] ?? `QR: ${humanizeSlug(cleanCampaign)}`,
      subtitle: 'QR Code',
    }
  }

  return {
    key: cleanChannel,
    channel: cleanChannel,
    campaign: null,
    label: CHANNEL_LABELS[cleanChannel] ?? humanizeSlug(cleanChannel),
    subtitle: null,
  }
}

export function periodRange(periodId = '7d', today = fortalezaToday()) {
  if (periodId === '30d') {
    const start = addDays(today, -29)
    const buckets = Array.from({ length: 30 }, (_, index) => addDays(start, index))
    return { id: '30d', start, end: today, mode: 'day', buckets }
  }
  if (periodId === '8w') {
    const currentWeek = weekStart(today)
    const start = addDays(currentWeek, -49)
    const buckets = Array.from({ length: 8 }, (_, index) => addDays(start, index * 7))
    return { id: '8w', start, end: today, mode: 'week', buckets }
  }
  const start = addDays(today, -6)
  const buckets = Array.from({ length: 7 }, (_, index) => addDays(start, index))
  return { id: '7d', start, end: today, mode: 'day', buckets }
}

function emptyCounts() {
  return { visita: 0, clique: 0, teste: 0, conta: 0 }
}

export function aggregateExplorerStats(docs, { periodId = '7d', today = fortalezaToday(), catalog = null } = {}) {
  const range = periodRange(periodId, today)
  const pageIndex = buildCatalogPageIndex(catalog)
  const totals = emptyCounts()

  const originMap = new Map()
  const pageMap = new Map()
  const bucketMap = new Map()

  for (const startKey of range.buckets) {
    if (range.mode === 'week') {
      const sunday = addDays(startKey, 6)
      const endKey = sunday > today ? today : sunday
      bucketMap.set(startKey, {
        key: isoWeekKey(startKey),
        start: startKey,
        end: endKey,
        label: formatShortDateNumeric(startKey),
        fullLabel: `${formatDayMonth(startKey)} a ${formatDayMonth(endKey)}`,
        isCurrent: startKey === weekStart(today),
        ...emptyCounts(),
      })
    } else {
      bucketMap.set(startKey, {
        key: startKey,
        start: startKey,
        end: startKey,
        label: formatShortDateNumeric(startKey),
        fullLabel: formatDayMonth(startKey),
        isCurrent: startKey === today,
        ...emptyCounts(),
      })
    }
  }

  for (const raw of docs ?? []) {
    if (!raw || typeof raw !== 'object') continue
    const { date, event, page, channel, campaign } = raw
    const count = Number(raw.count)
    if (!isDateKey(date) || date < range.start || date > range.end) continue
    if (!VALID_EVENTS.has(event) || !Number.isFinite(count) || count <= 0) continue

    totals[event] += count

    const originInfo = resolveOriginInfo(channel, campaign)
    let originRow = originMap.get(originInfo.key)
    if (!originRow) {
      originRow = { ...originInfo, ...emptyCounts() }
      originMap.set(originInfo.key, originRow)
    }
    originRow[event] += count

    const pageKey = typeof page === 'string' && page.trim() ? page.trim() : 'desconhecida'
    let pageRow = pageMap.get(pageKey)
    if (!pageRow) {
      const info = resolvePageInfo(pageKey, pageIndex)
      pageRow = { pageKey, label: info.label, kind: info.kind, ...emptyCounts() }
      pageMap.set(pageKey, pageRow)
    }
    pageRow[event] += count

    const bucketKey = range.mode === 'week' ? weekStart(date) : date
    const bucket = bucketMap.get(bucketKey)
    if (bucket) bucket[event] += count
  }

  const totalEvents = totals.visita + totals.clique + totals.teste + totals.conta
  const rates = {
    cliquePorVisita: totals.visita > 0 ? totals.clique / totals.visita : null,
    contaPorClique: totals.clique > 0 ? totals.conta / totals.clique : null,
  }

  const origins = [...originMap.values()]
    .map((row) => ({
      ...row,
      share: totals.visita > 0 ? row.visita / totals.visita : totalEvents > 0 ? (row.visita + row.clique + row.teste + row.conta) / totalEvents : 0,
    }))
    .sort((a, b) => {
      if (b.visita !== a.visita) return b.visita - a.visita
      if (b.conta !== a.conta) return b.conta - a.conta
      if (b.clique !== a.clique) return b.clique - a.clique
      const orderA = CHANNEL_ORDER[a.channel] ?? 99
      const orderB = CHANNEL_ORDER[b.channel] ?? 99
      if (orderA !== orderB) return orderA - orderB
      return a.label.localeCompare(b.label, 'pt-BR')
    })

  const pages = [...pageMap.values()].sort((a, b) => {
    if (b.visita !== a.visita) return b.visita - a.visita
    if (b.clique !== a.clique) return b.clique - a.clique
    if (b.teste !== a.teste) return b.teste - a.teste
    if (b.conta !== a.conta) return b.conta - a.conta
    return a.label.localeCompare(b.label, 'pt-BR')
  })

  const series = [...bucketMap.values()]
  const peak = series.reduce((best, item) => {
    if (!best) return item
    if (item.visita !== best.visita) return item.visita > best.visita ? item : best
    return item.conta > best.conta ? item : best
  }, null)

  return {
    range,
    totals: { ...totals, total: totalEvents },
    rates,
    hasData: totalEvents > 0,
    origins,
    pages,
    series,
    peak,
  }
}
