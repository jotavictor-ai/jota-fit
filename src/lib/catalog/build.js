// Transforma o export da Praxis no catálogo estático do app (public/catalog/exercises.v1.json).
// Funções puras: rodam no scripts/build-catalog.mjs e nos testes, sem arquivo nem rede.
import { GROUP_BY_MUSCLE, GROUP_NAMES, MUSCLES, focusFor, placeForEquipment, viewFor } from './muscles.js'
import { capitalize, normalize, slugify, tidy } from './text.js'

const VALID = new Set(MUSCLES)
const DELTS = '~delts' // resolvido pelo contexto: frente, ou posterior em exercício de costas

// Termos do dataset (inglês) -> chaves do react-body-highlighter.
const EN_MUSCLES = {
  pectorals: ['chest'],
  chest: ['chest'],
  'upper chest': ['chest'],
  lats: ['upper-back'],
  'latissimus dorsi': ['upper-back'],
  'upper back': ['upper-back'],
  back: ['upper-back'],
  rhomboids: ['upper-back'],
  traps: ['trapezius'],
  trapezius: ['trapezius'],
  delts: [DELTS],
  deltoids: [DELTS],
  shoulders: [DELTS],
  'rear deltoids': ['back-deltoids'],
  'rotator cuff': ['back-deltoids'],
  biceps: ['biceps'],
  brachialis: ['biceps'],
  triceps: ['triceps'],
  forearms: ['forearm'],
  wrists: ['forearm'],
  'wrist flexors': ['forearm'],
  'wrist extensors': ['forearm'],
  hands: ['forearm'],
  'grip muscles': ['forearm'],
  abs: ['abs'],
  abdominals: ['abs'],
  'lower abs': ['abs'],
  core: ['abs'],
  obliques: ['obliques'],
  'serratus anterior': ['obliques'],
  quads: ['quadriceps'],
  quadriceps: ['quadriceps'],
  hamstrings: ['hamstring'],
  glutes: ['gluteal'],
  calves: ['calves'],
  soleus: ['calves'],
  adductors: ['adductor'],
  groin: ['adductor'],
  'inner thighs': ['adductor'],
  abductors: ['abductors'],
  spine: ['lower-back'],
  'lower back': ['lower-back'],
  'levator scapulae': ['neck'],
  sternocleidomastoid: ['neck'],
  // Sem desenho correspondente: ficam de fora (cardio não pinta músculo).
  'cardiovascular system': [],
  'hip flexors': [],
  ankles: [],
  'ankle stabilizers': [],
  feet: [],
  shins: [],
}

// body_part do dataset, quando nada mais diz o músculo.
const BODY_PART = {
  chest: ['chest'],
  back: ['upper-back'],
  shoulders: [DELTS],
  'upper arms': ['biceps'],
  'lower arms': ['forearm'],
  'upper legs': ['quadriceps'],
  'lower legs': ['calves'],
  waist: ['abs'],
  neck: ['neck'],
  cardio: [],
}

// Termos em português dos exercícios próprios da Praxis ("Latíssimo, core, ombros"). Ordem importa.
const PT_MUSCLES = [
  [/^(ombro posterior|deltoide posterior|manguito)/, ['back-deltoids']],
  [/^(ombro|deltoide)/, [DELTS]],
  [/^(peito|peitoral)/, ['chest']],
  [/^(costas|dorsal|latissimo|redondo|romboide|escapula|estabilizadores escapulares)/, ['upper-back']],
  [/^trapezio/, ['trapezius']],
  [/^(core posterior|lombar)/, ['lower-back']],
  [/^biceps/, ['biceps']],
  [/^triceps/, ['triceps']],
  [/^(antebraco|punho|extensores do punho|flexores do punho)/, ['forearm']],
  [/^(obliquo|serratil)/, ['obliques']],
  [/^(abdomen|abdominal|reto abdominal|core)/, ['abs']],
  [/^quadriceps/, ['quadriceps']],
  [/^(posterior de coxa|posterior|isquiotibia)/, ['hamstring']],
  [/^gluteo/, ['gluteal']],
  [/^panturrilha/, ['calves']],
  [/^adutor/, ['adductor']],
  [/^abdutor/, ['abductors']],
]

const REAR_DELT = /\brear\b|reverse fly|revers fly|face pull|posterior|inverso/i

// Calistenia avançada vai para "Calistenia e skills" em vez do músculo.
const SKILL = /front lever|back lever|planche|handstand|parada de m[aã]o|hspu|muscle[- ]?up|\bl[- ]sit\b|\bv[- ]sit\b|dragon flag|human flag|straddle|skin the cat|pistol|archer|argolas|90°/i

// Lixo que não é exercício (registro de sessão solta da Praxis).
const EXCLUDED_NAMES = new Set(['Treino costas — academia nova (sem detalhe)'])

// Equipamento do dataset (inglês) -> filtro do app.
const EN_EQUIPMENT = {
  'body weight': 'Peso corporal',
  assisted: 'Peso corporal',
  dumbbell: 'Halter',
  barbell: 'Barra',
  'olympic barbell': 'Barra',
  'trap bar': 'Barra',
  'ez barbell': 'Barra EZ',
  'leverage machine': 'Máquina',
  'sled machine': 'Máquina',
  'upper body ergometer': 'Máquina',
  'skierg machine': 'Máquina',
  'stationary bike': 'Máquina',
  'elliptical machine': 'Máquina',
  'stepmill machine': 'Máquina',
  cable: 'Polia',
  band: 'Elástico',
  'resistance band': 'Elástico',
  kettlebell: 'Kettlebell',
  'smith machine': 'Smith',
  weighted: 'Outro',
  'stability ball': 'Outro',
  'medicine ball': 'Outro',
  'bosu ball': 'Outro',
  roller: 'Outro',
  'wheel roller': 'Outro',
  rope: 'Outro',
  hammer: 'Outro',
  tire: 'Outro',
}

// Texto livre em português ("Barra/halter", "Paralelas + elástico"): vale o primeiro equipamento citado.
const PT_EQUIPMENT = [
  [/^barra (ez|w)\b/, () => 'Barra EZ'],
  [/^barra fixa/, () => 'Peso corporal'],
  [/^barra/, (row) => (row.category === 'calisthenics' ? 'Peso corporal' : 'Barra')],
  [/^halter/, () => 'Halter'],
  [/^maquina/, () => 'Máquina'],
  [/^(polia|cabo)/, () => 'Polia'],
  [/^elastico/, () => 'Elástico'],
  [/^kettlebell/, () => 'Kettlebell'],
  [/^smith/, () => 'Smith'],
  [/^banco/, () => 'Banco'],
  [/^argola/, () => 'Argolas'],
  [/^paralel/, () => 'Paralelas'],
  [/^(peso corporal|parede|colchonete|solo|chao)/, () => 'Peso corporal'],
]

const GYM_ONLY_RAW = new Set(['tire', 'hammer', 'sled machine'])

const TRACKING = new Set(['reps', 'weight_reps', 'duration', 'distance'])

// ---------- texto ----------

function lowerAscii(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

// "sled 45в° leg press" (° lido como cp1251 no export) e sufixos "(male)" do dataset.
function cleanName(value) {
  return tidy(
    String(value ?? '')
      .replace(/в°/g, '°')
      .replace(/\((male|female)\)/gi, '')
      .replace(/\s(male|female)$/i, ''),
  )
}

function parseJson(value) {
  if (!value) return null
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

// Português ou inglês, pelo vocabulário (os textos próprios da Praxis misturam os dois).
function looksEnglish(text) {
  const words = lowerAscii(text).split(/[^a-z]+/)
  let en = 0
  let pt = 0
  for (const word of words) {
    if (['the', 'and', 'with', 'your', 'to', 'of', 'as', 'on', 'up', 'body', 'arms'].includes(word)) en += 1
    if (['de', 'do', 'da', 'com', 'sem', 'para', 'na', 'no', 'e', 'o', 'a', 'os', 'as', 'se', 'nao', 'ate'].includes(word)) pt += 1
  }
  return en > pt
}

function splitSentences(text) {
  return tidy(text)
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý0-9≤~])/)
    .map((part) => part.trim())
    .filter(Boolean)
}

// ---------- músculos ----------

function resolve(keys, { rear, backExercise }, role) {
  return keys.map((key) => {
    if (key !== DELTS) return key
    if (rear) return 'back-deltoids'
    return role === 'secondary' && backExercise ? 'back-deltoids' : 'front-deltoids'
  })
}

function mapEn(term, ctx, role) {
  const keys = EN_MUSCLES[lowerAscii(term)]
  return keys ? resolve(keys, ctx, role) : []
}

// "Latíssimo, core, ombros" -> [['upper-back'], ['abs'], ['front-deltoids']]
function mapPtList(text, ctx) {
  return lowerAscii(text)
    .split(/\s*,\s*|\s+e\s+|\s*\/\s*/)
    .map((term) => term.trim())
    .filter(Boolean)
    .map((term) => {
      const match = PT_MUSCLES.find(([pattern]) => pattern.test(term))
      return match ? resolve(match[1], ctx, 'list') : []
    })
    .filter((keys) => keys.length > 0)
}

function unique(list) {
  return [...new Set(list)].filter((key) => VALID.has(key))
}

function deltContext(row, names) {
  const target = lowerAscii(row.target_muscle)
  const bodyPart = lowerAscii(row.body_part)
  return {
    rear: REAR_DELT.test(names),
    backExercise: ['lats', 'upper back', 'traps', 'trapezius'].includes(target) || bodyPart === 'back',
  }
}

export function musclesFor(row, linked = null) {
  const names = `${row.name ?? ''} ${row.name_pt ?? ''}`
  const ctx = deltContext(row, names)
  let primary = []
  let secondary = []

  if (row.target_muscle) {
    primary = mapEn(row.target_muscle, ctx, 'primary')
    const list = parseJson(row.secondary_muscles_json)
    if (Array.isArray(list)) secondary = list.flatMap((term) => mapEn(term, ctx, 'secondary'))
    else if (row.muscle_group) secondary = mapPtList(row.muscle_group, ctx).flat()
  } else if (row.muscle_group && mapPtList(row.muscle_group, ctx).length > 0) {
    const [first, ...rest] = mapPtList(row.muscle_group, ctx)
    primary = first
    secondary = rest.flat()
  } else if (linked) {
    return musclesFor({ ...linked, name: row.name, name_pt: row.name_pt })
  } else if (row.body_part) {
    primary = resolve(BODY_PART[lowerAscii(row.body_part)] ?? [], ctx, 'primary')
  }

  primary = unique(primary)
  secondary = unique(secondary).filter((key) => !primary.includes(key))
  return { primary, secondary }
}

// ---------- equipamento, local, grupo, passos ----------

export function equipmentFor(row, linked = null) {
  const raw = lowerAscii(row.equipment)
  if (raw && EN_EQUIPMENT[raw]) return EN_EQUIPMENT[raw]
  if (raw) {
    const first = raw.split(/\s*(?:\/|\+|,|\bou\b)\s*/)[0].trim()
    const match = PT_EQUIPMENT.find(([pattern]) => pattern.test(first))
    if (match) return match[1](row)
    return 'Outro'
  }
  if (linked) return equipmentFor(linked)
  return row.category === 'calisthenics' || row.category === 'skill' ? 'Peso corporal' : 'Outro'
}

export function placeFor(equipment, rawEquipment = '') {
  if (GYM_ONLY_RAW.has(lowerAscii(rawEquipment))) return 'academia'
  return placeForEquipment(equipment)
}

export function groupFor(row, primary) {
  const names = `${row.name ?? ''} ${row.name_pt ?? ''}`
  if (row.category === 'cardio' || lowerAscii(row.target_muscle) === 'cardiovascular system') return 'Cardio'
  if (row.category === 'skill' || SKILL.test(names)) return 'Calistenia e skills'
  return GROUP_BY_MUSCLE[primary[0]] ?? null
}

export function stepsFor(row) {
  const json = parseJson(row.instructions_json)
  const pt = Array.isArray(json?.pt) ? json.pt.map(tidy).filter(Boolean) : []
  if (pt.length) return { steps: pt, stepsLang: 'pt' }
  const en = Array.isArray(json?.en) ? json.en.map(tidy).filter(Boolean) : []
  if (en.length) return { steps: en, stepsLang: 'en' }
  const text = tidy(row.instructions)
  if (!text) return { steps: [], stepsLang: 'pt' }
  return { steps: splitSentences(text), stepsLang: looksEnglish(text) ? 'en' : 'pt' }
}

// ---------- catálogo ----------

export function isExcluded(row) {
  if (row.status === 'archived') return 'arquivado'
  if (/smoke/i.test(row.name ?? '')) return 'teste'
  if (EXCLUDED_NAMES.has(tidy(row.name))) return 'não é exercício'
  // Variantes "(back pov)"/"(side pov)" só existiam por causa do vídeo: são o mesmo exercício.
  if (/\((back|side) pov\)/i.test(row.name ?? '')) return 'variante de câmera'
  return null
}

function dedupeKey(name) {
  return normalize(name.replace(/\([^)]*\)/g, ' '))
}

function itemFrom(row, { linked, curated }) {
  const isCatalog = row.source !== 'custom'
  const nameEn = isCatalog ? cleanName(row.name) : null
  const ptName = isCatalog ? (row.name_pt ? capitalize(cleanName(row.name_pt)) : capitalize(nameEn)) : cleanName(row.name)
  let { primary, secondary } = musclesFor(row, linked)
  if (curated?.primary) primary = unique(curated.primary)
  secondary = unique([...secondary, ...(curated?.secondary ?? [])]).filter((key) => !primary.includes(key))
  const equipment = equipmentFor(row, linked)
  return {
    id: null,
    name: curated?.name ?? ptName,
    nameEn,
    aliases: curated?.aliases ?? [],
    group: groupFor(row, primary),
    primary,
    secondary,
    view: viewFor(primary, secondary),
    focus: focusFor(primary, secondary),
    equipment,
    place: placeFor(equipment, row.equipment ?? ''),
    tracking: curated?.tracking ?? (TRACKING.has(row.tracking_type) ? row.tracking_type : 'reps'),
    ...stepsFor(row),
  }
}

// Ids estáveis: slug do nome em inglês (catálogo) ou do nome próprio (Praxis). Repetiu, ganha o id externo.
function assignIds(entries) {
  const counts = new Map()
  for (const { base } of entries) counts.set(base, (counts.get(base) ?? 0) + 1)
  const used = new Set()
  for (const entry of entries) {
    let id = counts.get(entry.base) > 1 && entry.ext ? `${entry.base}-${entry.ext}` : entry.base
    let n = 2
    while (used.has(id)) id = `${entry.base}-${n++}`
    used.add(id)
    entry.item.id = id
  }
}

// `idByRow`: id da linha da Praxis -> id do item no catálogo (a migração da fase 6 usa para achar o
// exercício das sessões). O próprio da Praxis que saiu como duplicata aponta para o item que ficou.
export function buildCatalog(rows, curatedList = []) {
  const curated = new Map(curatedList.map((entry, rank) => [entry.ext, { ...entry, rank }]))
  const byExt = new Map(rows.filter((row) => row.source !== 'custom' && row.catalog_external_id).map((row) => [row.catalog_external_id, row]))
  const report = { excluded: [], duplicates: [], withoutGroup: [] }
  const entries = []
  const seen = new Set()
  const firstByKey = new Map()
  const duplicateRows = []

  // Catálogo primeiro: os exercícios próprios da Praxis com o mesmo nome viram duplicata.
  const ordered = [...rows].sort((a, b) => Number(a.source === 'custom') - Number(b.source === 'custom'))
  for (const row of ordered) {
    const reason = isExcluded(row)
    if (reason) {
      report.excluded.push(`${row.name} (${reason})`)
      continue
    }
    const isCatalog = row.source !== 'custom'
    const ext = row.catalog_external_id ?? null
    const linked = !isCatalog && ext ? (byExt.get(ext) ?? null) : null
    const cur = isCatalog ? curated.get(ext) : null
    const item = itemFrom(row, { linked, curated: cur })
    // Variantes do catálogo ("Paralelas (peito)" e "(tríceps)") ficam; o próprio da Praxis com o
    // mesmo nome de um item do catálogo ("Cadeira extensora", "Tríceps testa") sai.
    const key = dedupeKey(item.name)
    if (!isCatalog && seen.has(key)) {
      report.duplicates.push(item.name)
      duplicateRows.push([row.id, key])
      continue
    }
    seen.add(key)
    if (!item.group) {
      report.withoutGroup.push(item.name)
      continue
    }
    const entry = { item, ext, rank: cur ? cur.rank : Infinity, base: slugify(item.nameEn ?? item.name), rowId: row.id }
    if (!firstByKey.has(key)) firstByKey.set(key, entry)
    entries.push(entry)
  }

  assignIds(entries)
  const idByRow = {}
  for (const entry of entries) if (entry.rowId != null) idByRow[entry.rowId] = entry.item.id
  for (const [rowId, key] of duplicateRows) if (rowId != null && firstByKey.has(key)) idByRow[rowId] = firstByKey.get(key).item.id
  const groupOrder = new Map(GROUP_NAMES.map((name, index) => [name, index]))
  entries.sort(
    (a, b) =>
      groupOrder.get(a.item.group) - groupOrder.get(b.item.group) ||
      a.rank - b.rank ||
      a.item.name.localeCompare(b.item.name, 'pt-BR'),
  )
  return { items: entries.map((entry) => entry.item), report, idByRow }
}
