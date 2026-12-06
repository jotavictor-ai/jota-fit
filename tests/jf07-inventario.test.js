import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { describe, expect, test } from 'vitest'

describe('inventário JF-07', () => {
  test('lista formas, tamanhos e campos inesperados sem alterar o backup', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jf07-inventario-'))
    try {
      const input = join(dir, 'backup.json')
      const backup = JSON.stringify({
        'users/u/programs/p': { name: 'A', days: [{ id: 'd', name: 'D', focus: '', items: [{ id: 'i', exerciseId: 'x', ex: {}, sets: 2, restSec: 60, intruso: true }] }], active: true, createdBy: 'u', createdByName: 'U', videoUrls: [], createdAt: {}, updatedAt: {}, extra: 1 },
        'users/u/sessions/s': { exercises: [{ itemId: 'i', exerciseId: 'x', ex: {}, target: {}, sets: [{ type: 'work', done: true, reps: 8 }] }], status: 'done' },
        'users/u/foodDays/2026-12-06': { items: [{ id: 'f', name: 'Arroz', slot: 'almoco', qty: {}, per: {}, inesperado: 1 }], date: '2026-12-06' },
      })
      writeFileSync(input, backup)
      const result = spawnSync(process.execPath, ['scripts/jf07-inventario.mjs', '--input', input], { encoding: 'utf8' })
      expect(result.status).toBe(0)
      expect(result.stdout).toContain('programs | 1')
      expect(result.stdout).toContain('sessions | 1')
      expect(result.stdout).toContain('foodDays | 1')
      expect(result.stdout).toContain('programs/pai.extra: 1')
      expect(result.stdout).toContain('programs/itemOuSerie.intruso: 1')
      expect(result.stdout).toContain('foodDays/item.inesperado: 1')
      expect(result.stdout).toContain(`${Buffer.byteLength(JSON.stringify(JSON.parse(backup)['users/u/programs/p']))}`)
      expect(readFileSync(input, 'utf8')).toBe(backup)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('exige um arquivo de entrada explícito', () => {
    const result = spawnSync(process.execPath, ['scripts/jf07-inventario.mjs'], { encoding: 'utf8' })
    expect(result.status).toBe(2)
    expect(result.stderr).toContain('--input')
  })
})
