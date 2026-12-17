// Blocos fixos do treino (sem Firebase): Skill, Força, Músculo e Core.
// Programa ou sessão sem `block` em nenhum item segue como lista simples (sem blocos na tela).

export const TRAINING_BLOCKS = ['skill', 'forca', 'musculo', 'core']

export const BLOCK_META = {
  skill: {
    id: 'skill',
    label: 'Skill',
    badge: 'Calistenia',
    tone: 'calisthenics',
    description: 'Degrau atual da trilha na calistenia',
  },
  forca: {
    id: 'forca',
    label: 'Força',
    badge: 'Base pesada',
    tone: 'strength',
    description: 'Base pesada, 5 a 8 repetições',
  },
  musculo: {
    id: 'musculo',
    label: 'Músculo',
    badge: 'Academia',
    tone: 'gym',
    description: 'Academia para volume, 8 a 12 repetições',
  },
  core: {
    id: 'core',
    label: 'Core',
    badge: 'Calistenia',
    tone: 'calisthenics',
    description: 'Tronco e estabilidade na calistenia',
  },
}

export function isTrainingBlock(value) {
  return typeof value === 'string' && TRAINING_BLOCKS.includes(value)
}

export function blockMeta(block) {
  return isTrainingBlock(block) ? BLOCK_META[block] : null
}

export function hasBlocks(items) {
  return Array.isArray(items) && items.some((item) => isTrainingBlock(item?.block))
}

export function programHasBlocks(program) {
  return Array.isArray(program?.days) && program.days.some((day) => hasBlocks(day?.items))
}

// Agrupa itens na ordem fixa Skill → Força → Músculo → Core.
// Sem `block` em nenhum item devolve null: a tela mantém a lista simples de hoje.
export function groupItemsByBlock(items) {
  if (!hasBlocks(items)) return null
  const buckets = new Map(TRAINING_BLOCKS.map((id) => [id, []]))
  const rest = []
  items.forEach((item, index) => {
    if (isTrainingBlock(item?.block)) buckets.get(item.block).push({ item, index })
    else rest.push({ item, index })
  })
  const groups = TRAINING_BLOCKS.map((id) => ({
    ...BLOCK_META[id],
    entries: buckets.get(id),
  }))
  if (rest.length) {
    groups.push({
      id: 'outros',
      label: 'Outros',
      badge: null,
      tone: 'neutral',
      description: 'Exercícios fora dos 4 blocos',
      entries: rest,
    })
  }
  return groups
}
