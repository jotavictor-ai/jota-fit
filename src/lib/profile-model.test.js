import { describe, expect, test } from 'vitest'
import { buildNewProfile, cleanName, resolveRole, validateName } from './profile-model.js'

describe('buildNewProfile', () => {
  test('nasce aluno, com dados do Google', () => {
    const now = new Date('2026-10-15T12:00:00Z')
    const profile = buildNewProfile(
      { displayName: '  João Victor ', email: 'joao@exemplo.com', photoURL: 'https://x/y.png' },
      now,
    )
    expect(profile).toEqual({
      name: 'João Victor',
      email: 'joao@exemplo.com',
      photoURL: 'https://x/y.png',
      role: 'aluno',
      createdAt: now,
      updatedAt: now,
    })
  })

  test('link por e-mail: sem nome e sem foto', () => {
    const profile = buildNewProfile({ displayName: null, email: 'ana@exemplo.com', photoURL: null }, 1)
    expect(profile.name).toBe('')
    expect(profile.photoURL).toBeNull()
    expect(profile.role).toBe('aluno')
  })

  test('nome longo é cortado em 80 (limite das regras)', () => {
    expect(buildNewProfile({ displayName: 'a'.repeat(120), email: 'a@b.c' }, 1).name).toHaveLength(80)
  })
})

describe('nome', () => {
  test('limpa espaços', () => {
    expect(cleanName('  Ana   Souza ')).toBe('Ana Souza')
  })

  test('valida tamanho', () => {
    expect(validateName(' A ')).toMatch(/2 letras/)
    expect(validateName('x'.repeat(81))).toMatch(/80/)
    expect(validateName('Ana')).toBeNull()
  })
})

describe('resolveRole', () => {
  test('claim manda', () => {
    expect(resolveRole('personal', 'aluno')).toBe('personal')
    expect(resolveRole('aluno', 'personal')).toBe('aluno')
  })

  test('sem claim, usa o espelho do documento', () => {
    expect(resolveRole(null, 'personal')).toBe('personal')
    expect(resolveRole(null, undefined)).toBe('aluno')
    expect(resolveRole(undefined, 'qualquer')).toBe('aluno')
  })
})
