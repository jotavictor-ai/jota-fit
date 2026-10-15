// Vocabulário do catálogo: músculos (chaves do react-body-highlighter), grupos, equipamento e registro.
// Usado pelo build do catálogo, pelas regras de exibição e pelos formulários.

// Músculos que o desenho pinta. `head`, `knees` e `soleus` existem no desenho mas não são alvo de exercício.
export const MUSCLES = [
  'chest',
  'upper-back',
  'trapezius',
  'lower-back',
  'front-deltoids',
  'back-deltoids',
  'biceps',
  'triceps',
  'forearm',
  'abs',
  'obliques',
  'quadriceps',
  'hamstring',
  'gluteal',
  'calves',
  'adductor',
  'abductors',
  'neck',
]

export const MUSCLE_LABELS = {
  chest: 'Peito',
  'upper-back': 'Costas',
  trapezius: 'Trapézio',
  'lower-back': 'Lombar',
  'front-deltoids': 'Ombro (frente)',
  'back-deltoids': 'Ombro (posterior)',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearm: 'Antebraço',
  abs: 'Abdômen',
  obliques: 'Oblíquos',
  quadriceps: 'Quadríceps',
  hamstring: 'Posterior de coxa',
  gluteal: 'Glúteos',
  calves: 'Panturrilha',
  adductor: 'Adutores',
  abductors: 'Abdutores',
  neck: 'Pescoço',
}

// Vista em que o músculo existe e aparece melhor no desenho.
export const MUSCLE_VIEW = {
  chest: 'anterior',
  'front-deltoids': 'anterior',
  biceps: 'anterior',
  forearm: 'anterior',
  abs: 'anterior',
  obliques: 'anterior',
  quadriceps: 'anterior',
  abductors: 'anterior',
  neck: 'anterior',
  'upper-back': 'posterior',
  trapezius: 'posterior',
  'lower-back': 'posterior',
  'back-deltoids': 'posterior',
  triceps: 'posterior',
  gluteal: 'posterior',
  hamstring: 'posterior',
  adductor: 'posterior',
  calves: 'posterior',
}

// Faixa do corpo onde o músculo fica (recorte do thumb de 60 px).
export const MUSCLE_FOCUS = {
  chest: 'upper',
  'front-deltoids': 'upper',
  'back-deltoids': 'upper',
  trapezius: 'upper',
  'upper-back': 'upper',
  biceps: 'upper',
  triceps: 'upper',
  neck: 'upper',
  abs: 'mid',
  obliques: 'mid',
  'lower-back': 'mid',
  forearm: 'mid',
  gluteal: 'lower',
  quadriceps: 'lower',
  hamstring: 'lower',
  adductor: 'lower',
  abductors: 'lower',
  calves: 'lower',
}

// Grupos da biblioteca, na ordem dos cards. `muscles`/`soft`/`view`/`focus` desenham o card do grupo
// (cardio não tem músculo-alvo: as pernas aparecem apagadas, como nos exercícios do grupo).
export const GROUPS = [
  { name: 'Peito', muscles: ['chest'], view: 'anterior', focus: 'upper' },
  { name: 'Costas', muscles: ['upper-back', 'trapezius', 'lower-back'], view: 'posterior', focus: 'upper' },
  { name: 'Ombros', muscles: ['front-deltoids', 'back-deltoids'], view: 'anterior', focus: 'upper' },
  { name: 'Bíceps', muscles: ['biceps'], view: 'anterior', focus: 'upper' },
  { name: 'Tríceps', muscles: ['triceps'], view: 'posterior', focus: 'upper' },
  { name: 'Antebraço', muscles: ['forearm'], view: 'anterior', focus: 'mid' },
  { name: 'Abdômen', muscles: ['abs', 'obliques'], view: 'anterior', focus: 'mid' },
  { name: 'Quadríceps', muscles: ['quadriceps'], view: 'anterior', focus: 'lower' },
  { name: 'Posterior de coxa', muscles: ['hamstring'], view: 'posterior', focus: 'lower' },
  { name: 'Glúteos', muscles: ['gluteal', 'adductor'], view: 'posterior', focus: 'lower' },
  { name: 'Panturrilha', muscles: ['calves'], view: 'posterior', focus: 'lower' },
  { name: 'Cardio', muscles: [], soft: ['quadriceps', 'hamstring', 'calves'], view: 'anterior', focus: 'full' },
  { name: 'Calistenia e skills', muscles: ['front-deltoids', 'chest', 'abs', 'biceps'], view: 'anterior', focus: 'full' },
]

export const GROUP_NAMES = GROUPS.map((group) => group.name)

// Grupo pelo músculo principal.
export const GROUP_BY_MUSCLE = {
  chest: 'Peito',
  'upper-back': 'Costas',
  trapezius: 'Costas',
  'lower-back': 'Costas',
  neck: 'Costas',
  'front-deltoids': 'Ombros',
  'back-deltoids': 'Ombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearm: 'Antebraço',
  abs: 'Abdômen',
  obliques: 'Abdômen',
  quadriceps: 'Quadríceps',
  hamstring: 'Posterior de coxa',
  gluteal: 'Glúteos',
  adductor: 'Glúteos',
  abductors: 'Glúteos',
  calves: 'Panturrilha',
}

export const EQUIPMENT = [
  'Peso corporal',
  'Halter',
  'Barra',
  'Barra EZ',
  'Máquina',
  'Polia',
  'Elástico',
  'Kettlebell',
  'Smith',
  'Banco',
  'Argolas',
  'Paralelas',
  'Outro',
]

export const PLACES = { casa: 'Casa', academia: 'Academia', ambos: 'Casa ou academia' }

// Dá para fazer em casa? Então vale para os dois lugares.
const HOME_FRIENDLY = new Set(['Peso corporal', 'Halter', 'Elástico', 'Kettlebell', 'Argolas', 'Paralelas', 'Outro'])

export function placeForEquipment(equipment) {
  return HOME_FRIENDLY.has(equipment) ? 'ambos' : 'academia'
}

export const TRACKING = {
  weight_reps: 'Carga e repetições',
  reps: 'Repetições',
  duration: 'Tempo',
  distance: 'Distância',
}

// Recorte que mostra o músculo: posição e tamanho da janela no desenho (viewBox 100 × 200).
export const FOCUS_WINDOW = {
  upper: { y: 2, size: 72 },
  mid: { y: 34, size: 76 },
  lower: { y: 88, size: 90 },
  // Panturrilha fica abaixo da janela "lower": recorte próprio, do joelho para baixo.
  calves: { y: 118, size: 82 },
  full: { y: 0, size: 200 },
}

export function cropFor(focus, primary = []) {
  return FOCUS_WINDOW[primary[0] === 'calves' ? 'calves' : focus] ?? FOCUS_WINDOW.upper
}

export function viewFor(primary = [], secondary = []) {
  const first = primary[0] ?? secondary[0]
  return MUSCLE_VIEW[first] ?? 'anterior'
}

export function focusFor(primary = [], secondary = []) {
  const first = primary[0] ?? secondary[0]
  return MUSCLE_FOCUS[first] ?? 'mid'
}

// Músculos que aparecem na vista pedida (o desenho de frente não tem glúteo, o de costas não tem peito).
const ANTERIOR = new Set(['chest', 'obliques', 'abs', 'biceps', 'triceps', 'neck', 'front-deltoids', 'abductors', 'quadriceps', 'calves', 'forearm'])
const POSTERIOR = new Set(['trapezius', 'back-deltoids', 'upper-back', 'triceps', 'lower-back', 'forearm', 'gluteal', 'adductor', 'hamstring', 'calves'])

export function visibleIn(view, muscles = []) {
  const set = view === 'posterior' ? POSTERIOR : ANTERIOR
  return muscles.filter((muscle) => set.has(muscle))
}
