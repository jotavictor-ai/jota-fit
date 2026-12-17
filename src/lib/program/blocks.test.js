import { describe, expect, test } from 'vitest'
import { BLOCK_META, TRAINING_BLOCKS, blockMeta, groupItemsByBlock, hasBlocks, isTrainingBlock, programHasBlocks } from './blocks.js'

describe('blocos de treino', () => {
  test('ordem fixa: Skill, Força, Músculo, Core', () => {
    expect(TRAINING_BLOCKS).toEqual(['skill', 'forca', 'musculo', 'core'])
    expect(TRAINING_BLOCKS.map((id) => BLOCK_META[id].label)).toEqual(['Skill', 'Força', 'Músculo', 'Core'])
  })

  test('valida apenas os 4 ids permitidos', () => {
    for (const id of TRAINING_BLOCKS) expect(isTrainingBlock(id)).toBe(true)
    for (const bad of ['', null, undefined, 'cardio', 'SKILL', 1]) expect(isTrainingBlock(bad)).toBe(false)
    expect(blockMeta('skill')?.badge).toBe('Calistenia')
    expect(blockMeta('invalido')).toBeNull()
  })

  test('itens sem block devolvem null (programa antigo ou do personal igual a hoje)', () => {
    const legacy = [{ id: 'i1' }, { id: 'i2' }]
    expect(hasBlocks(legacy)).toBe(false)
    expect(groupItemsByBlock(legacy)).toBeNull()
    expect(programHasBlocks({ days: [{ items: legacy }] })).toBe(false)
  })

  test('itens com block agrupam nos 4 cards fixos preservando índices originais', () => {
    const items = [
      { id: 'c1', block: 'core' },
      { id: 'f1', block: 'forca' },
      { id: 's1', block: 'skill' },
      { id: 'm1', block: 'musculo' },
      { id: 'f2', block: 'forca' },
    ]
    expect(hasBlocks(items)).toBe(true)
    expect(programHasBlocks({ days: [{ items }] })).toBe(true)
    const groups = groupItemsByBlock(items)
    expect(groups.map((g) => g.id)).toEqual(['skill', 'forca', 'musculo', 'core'])
    expect(groups.map((g) => g.entries.map((e) => [e.item.id, e.index]))).toEqual([
      [['s1', 2]],
      [['f1', 1], ['f2', 4]],
      [['m1', 3]],
      [['c1', 0]],
    ])
  })

  test('itens sem block misturados com blocos vão para Outros sem sumir', () => {
    const items = [{ id: 's1', block: 'skill' }, { id: 'x1' }]
    const groups = groupItemsByBlock(items)
    expect(groups.map((g) => g.id)).toEqual(['skill', 'forca', 'musculo', 'core', 'outros'])
    expect(groups.at(-1).entries).toEqual([{ item: { id: 'x1' }, index: 1 }])
  })
})
