// Formato e validação da figura de pose guardada no YAML da skill (campo `pose`).
// Puro: roda no build do catálogo, nas páginas públicas e no app.
//
// Estrutura da pose (cinemática direta vista de lado, ângulos anatômicos em graus):
// {
//   alt: string (8..240 caracteres, descrição acessível da posição em português),
//   view: 'side' | 'front' (padrão 'side'; 'front' mostra o plano frontal do atleta, usado na bandeira),
//   facing?: 'right' | 'left' (padrão 'right'; direção frontal do atleta em pé),
//   ground?: number (0.20..0.96, padrão 0.88; altura relativa da linha do chão no viewBox),
//   joints: {
//     trunk: -180..180    // inclinação do tronco: 0 = em pé, 90 = prancha, 180 = invertido, -90 = supino
//     spine: -45..60      // flexão (+) ou extensão (-) da coluna torácica em relação ao tronco
//     neck: -70..70       // flexão (+) queixo no peito ou extensão (-) olhando para cima/mãos
//     scapula?: -20..25   // opcional: protração/elevação escapular (+) ou retração (-)
//     shoulder: -165..200 // flexão/extensão do ombro (0 = braço ao lado, 90 = à frente, 180 = acima, -165 = hiperextensão) ou { left, right }
//     elbow: 0..155       // flexão anatômica do cotovelo (0 = esticado, 90 = dobrado a 90°) ou { left, right }
//     wrist: -95..95      // extensão (+) ou flexão (-) do punho (90 = mão espalmada no chão) ou { left, right }
//     hip: -45..160       // flexão (+) ou extensão (-) do quadril (0 = alinhado, 90 = em L) ou { left, right }
//     knee: 0..155        // flexão anatômica do joelho (0 = esticado, 90 = dobrado a 90°) ou { left, right }
//     ankle: -65..65      // dorsiflexão (+) ou ponta de pé (-) (0 = pé a 90° da canela) ou { left, right }
//   },
//   contact: string[]     // pontos apoiados (1..6 itens sem repetição de POSE_CONTACTS),
//   props?: Array<Prop>   // aparelhos desenhados (padrão [{ type: 'chao' }]): chao, parede, banco, barra, paralelas, elastico, argolas, barra-baixa, poste, paralelas-baixas, carga
// }

export const POSE_VIEWS = ['side', 'front']
export const POSE_FACINGS = ['right', 'left']

export const POSE_JOINT_RANGES = Object.freeze({
  trunk: [-180, 180],
  spine: [-45, 60],
  neck: [-70, 70],
  scapula: [-20, 25],
  shoulder: [-165, 200],
  elbow: [0, 155],
  wrist: [-95, 95],
  hip: [-45, 160],
  knee: [0, 155],
  ankle: [-65, 65],
})

export const REQUIRED_JOINTS = ['trunk', 'spine', 'neck', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']
export const PAIRED_JOINTS = new Set(['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'])

export const POSE_CONTACTS = [
  'maos',
  'mao-esq',
  'mao-dir',
  'antebracos',
  'pes',
  'pe-esq',
  'pe-dir',
  'calcanhares',
  'pontas-pes',
  'cabeca',
  'lombar',
]

export const POSE_PROPS = [
  'chao',
  'parede',
  'banco',
  'barra',
  'paralelas',
  'elastico',
  'argolas',
  'barra-baixa',
  'poste',
  'paralelas-baixas',
  'carga',
]

const TOP_KEYS = new Set(['alt', 'view', 'facing', 'ground', 'joints', 'contact', 'props'])
const JOINT_KEYS = new Set(Object.keys(POSE_JOINT_RANGES))
const SIDE_KEYS = new Set(['left', 'right'])
const PROP_SIDES = new Set(['left', 'right'])
const BENCH_SUPPORTS = new Set(['maos', 'pes'])
const BAR_SUPPORTS = new Set(['maos', 'elastico'])
const PARALLEL_MODES = new Set(['horizontais', 'rack'])
const ELASTIC_FROM = new Set(['barra', 'paralelas'])
const ELASTIC_TO = new Set(['pes', 'joelhos', 'quadril'])
const ELASTIC_WEIGHTS = new Set(['grosso', 'medio', 'fino'])
const CARGA_KINDS = new Set(['anilha', 'colete'])

const PROP_ALLOWED_KEYS = {
  chao: new Set(['type']),
  parede: new Set(['type', 'side', 'x']),
  banco: new Set(['type', 'side', 'x', 'width', 'height', 'support']),
  barra: new Set(['type', 'y', 'width', 'support']),
  paralelas: new Set(['type', 'y', 'width', 'mode', 'x']),
  elastico: new Set(['type', 'from', 'to', 'weight']),
  argolas: new Set(['type', 'y']),
  'barra-baixa': new Set(['type', 'y', 'width']),
  poste: new Set(['type', 'side', 'x']),
  'paralelas-baixas': new Set(['type', 'width', 'height']),
  carga: new Set(['type', 'kind', 'drop']),
}

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isFiniteNum = (value) => typeof value === 'number' && Number.isFinite(value)
const inRange = (value, min, max) => isFiniteNum(value) && value >= min && value <= max

function checkUnknownKeys(record, allowed, at, label, problems) {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) problems.push(`${at}: campo desconhecido "${key}" em ${label}`)
  }
}

function validateJointValue(name, value, at, problems) {
  const [min, max] = POSE_JOINT_RANGES[name]
  if (isFiniteNum(value)) {
    if (value < min || value > max) {
      problems.push(`${at}: pose.joints.${name} (${value}°) precisa estar entre ${min}° e ${max}°`)
    }
    return
  }
  if (PAIRED_JOINTS.has(name) && isRecord(value)) {
    checkUnknownKeys(value, SIDE_KEYS, at, `pose.joints.${name}`, problems)
    for (const side of ['left', 'right']) {
      if (!Object.hasOwn(value, side)) {
        problems.push(`${at}: pose.joints.${name} precisa informar "${side}"`)
      } else if (!inRange(value[side], min, max)) {
        problems.push(`${at}: pose.joints.${name}.${side} precisa ser um número entre ${min}° e ${max}°`)
      }
    }
    return
  }
  const hint = PAIRED_JOINTS.has(name) ? `número ou { left, right } entre ${min}° e ${max}°` : `número entre ${min}° e ${max}°`
  problems.push(`${at}: pose.joints.${name} precisa ser ${hint}`)
}

function validateProp(prop, index, at, problems) {
  const label = `pose.props[${index}]`
  if (!isRecord(prop)) {
    problems.push(`${at}: ${label} precisa ser um objeto com "type"`)
    return
  }
  if (!POSE_PROPS.includes(prop.type)) {
    problems.push(`${at}: ${label}.type precisa ser um de ${POSE_PROPS.join(', ')}`)
    return
  }
  checkUnknownKeys(prop, PROP_ALLOWED_KEYS[prop.type], at, label, problems)

  if (prop.type === 'parede') {
    if (!PROP_SIDES.has(prop.side)) problems.push(`${at}: ${label}.side precisa ser "left" ou "right"`)
    if (prop.x !== undefined && !inRange(prop.x, 0.05, 0.95)) problems.push(`${at}: ${label}.x precisa estar entre 0.05 e 0.95`)
  } else if (prop.type === 'banco') {
    if (prop.side !== undefined && !PROP_SIDES.has(prop.side)) problems.push(`${at}: ${label}.side precisa ser "left" ou "right"`)
    if (prop.x !== undefined && !inRange(prop.x, 0.05, 0.95)) problems.push(`${at}: ${label}.x precisa estar entre 0.05 e 0.95`)
    if (prop.width !== undefined && !inRange(prop.width, 0.1, 0.6)) problems.push(`${at}: ${label}.width precisa estar entre 0.1 e 0.6`)
    if (prop.height !== undefined && !inRange(prop.height, 0.06, 0.55)) problems.push(`${at}: ${label}.height precisa estar entre 0.06 e 0.55`)
    if (prop.support !== undefined && !BENCH_SUPPORTS.has(prop.support)) problems.push(`${at}: ${label}.support precisa ser "maos" ou "pes"`)
  } else if (prop.type === 'barra') {
    if (prop.y !== undefined && !inRange(prop.y, 0.06, 0.78)) problems.push(`${at}: ${label}.y precisa estar entre 0.06 e 0.78`)
    if (prop.width !== undefined && !inRange(prop.width, 0.2, 0.95)) problems.push(`${at}: ${label}.width precisa estar entre 0.2 e 0.95`)
    if (prop.support !== undefined && !BAR_SUPPORTS.has(prop.support)) problems.push(`${at}: ${label}.support precisa ser "maos" ou "elastico"`)
  } else if (prop.type === 'paralelas') {
    if (prop.y !== undefined && !inRange(prop.y, 0.3, 0.84)) problems.push(`${at}: ${label}.y precisa estar entre 0.3 e 0.84`)
    if (prop.width !== undefined && !inRange(prop.width, 0.25, 0.85)) problems.push(`${at}: ${label}.width precisa estar entre 0.25 e 0.85`)
    if (prop.mode !== undefined && !PARALLEL_MODES.has(prop.mode)) problems.push(`${at}: ${label}.mode precisa ser "horizontais" ou "rack"`)
    if (prop.x !== undefined && !inRange(prop.x, 0.15, 0.85)) problems.push(`${at}: ${label}.x precisa estar entre 0.15 e 0.85`)
  } else if (prop.type === 'elastico') {
    if (!ELASTIC_FROM.has(prop.from)) problems.push(`${at}: ${label}.from precisa ser "barra" ou "paralelas"`)
    if (!ELASTIC_TO.has(prop.to)) problems.push(`${at}: ${label}.to precisa ser "pes", "joelhos" ou "quadril"`)
    if (prop.weight !== undefined && !ELASTIC_WEIGHTS.has(prop.weight)) problems.push(`${at}: ${label}.weight precisa ser "grosso", "medio" ou "fino"`)
  } else if (prop.type === 'argolas') {
    if (prop.y !== undefined && !inRange(prop.y, 0.18, 0.84)) problems.push(`${at}: ${label}.y precisa estar entre 0.18 e 0.84`)
  } else if (prop.type === 'barra-baixa') {
    if (prop.y !== undefined && !inRange(prop.y, 0.24, 0.82)) problems.push(`${at}: ${label}.y precisa estar entre 0.24 e 0.82`)
    if (prop.width !== undefined && !inRange(prop.width, 0.14, 0.85)) problems.push(`${at}: ${label}.width precisa estar entre 0.14 e 0.85`)
  } else if (prop.type === 'poste') {
    if (prop.side !== undefined && !PROP_SIDES.has(prop.side)) problems.push(`${at}: ${label}.side precisa ser "left" ou "right"`)
    if (prop.x !== undefined && !inRange(prop.x, 0.08, 0.92)) problems.push(`${at}: ${label}.x precisa estar entre 0.08 e 0.92`)
  } else if (prop.type === 'paralelas-baixas') {
    if (prop.width !== undefined && !inRange(prop.width, 0.14, 0.48)) problems.push(`${at}: ${label}.width precisa estar entre 0.14 e 0.48`)
    if (prop.height !== undefined && !inRange(prop.height, 0.05, 0.18)) problems.push(`${at}: ${label}.height precisa estar entre 0.05 e 0.18`)
  } else if (prop.type === 'carga') {
    if (prop.kind !== undefined && !CARGA_KINDS.has(prop.kind)) problems.push(`${at}: ${label}.kind precisa ser "anilha" ou "colete"`)
    if (prop.drop !== undefined && !inRange(prop.drop, 0.06, 0.24)) problems.push(`${at}: ${label}.drop precisa estar entre 0.06 e 0.24`)
  }
}

// Devolve a lista de problemas (frases em PT-BR com `at` no começo); vazia quando a pose está boa.
export function validatePose(pose, at) {
  if (!isRecord(pose)) return [`${at}: pose precisa ser um objeto com os ângulos das articulações`]
  const problems = []

  checkUnknownKeys(pose, TOP_KEYS, at, 'pose', problems)

  if (typeof pose.alt !== 'string' || pose.alt.trim().length < 8 || pose.alt.trim().length > 240) {
    problems.push(`${at}: pose.alt precisa descrever a posição em português (8 a 240 caracteres)`)
  }
  if (!POSE_VIEWS.includes(pose.view)) {
    problems.push(`${at}: pose.view precisa ser ${POSE_VIEWS.map((v) => `"${v}"`).join(' ou ')}`)
  }
  if (pose.facing !== undefined && !POSE_FACINGS.includes(pose.facing)) {
    problems.push(`${at}: pose.facing precisa ser "right" ou "left"`)
  }
  if (pose.ground !== undefined && !inRange(pose.ground, 0.2, 0.96)) {
    problems.push(`${at}: pose.ground precisa estar entre 0.2 e 0.96`)
  }

  if (!isRecord(pose.joints)) {
    problems.push(`${at}: pose.joints precisa ser um objeto com os ângulos das articulações`)
  } else {
    checkUnknownKeys(pose.joints, JOINT_KEYS, at, 'pose.joints', problems)
    for (const joint of REQUIRED_JOINTS) {
      if (!Object.hasOwn(pose.joints, joint)) {
        problems.push(`${at}: falta pose.joints.${joint}`)
      } else {
        validateJointValue(joint, pose.joints[joint], at, problems)
      }
    }
    if (Object.hasOwn(pose.joints, 'scapula')) {
      validateJointValue('scapula', pose.joints.scapula, at, problems)
    }
  }

  if (!Array.isArray(pose.contact) || pose.contact.length < 1 || pose.contact.length > 6) {
    problems.push(`${at}: pose.contact precisa ser uma lista com 1 a 6 pontos de apoio`)
  } else {
    if (new Set(pose.contact).size !== pose.contact.length) {
      problems.push(`${at}: pose.contact não pode repetir pontos de apoio`)
    }
    for (const point of pose.contact) {
      if (!POSE_CONTACTS.includes(point)) {
        problems.push(`${at}: ponto de apoio desconhecido "${point}" em pose.contact`)
      }
    }
  }

  if (pose.props !== undefined) {
    if (!Array.isArray(pose.props) || pose.props.length > 6) {
      problems.push(`${at}: pose.props precisa ser uma lista com até 6 aparelhos`)
    } else {
      pose.props.forEach((prop, index) => validateProp(prop, index, at, problems))
    }
  }

  return problems
}
