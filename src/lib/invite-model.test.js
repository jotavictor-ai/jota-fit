import { describe, expect, test } from 'vitest'
import {
  TOKEN_BYTES,
  cleanNote,
  generateToken,
  inviteExpiry,
  inviteLink,
  inviteState,
  isExpired,
  isValidToken,
  linkId,
  safeNext,
  toMillis,
  validateNote,
} from './invite-model.js'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 9, 15, 12)

describe('generateToken', () => {
  test('32 caracteres base64url (192 bits)', () => {
    const token = generateToken()
    expect(token).toHaveLength(32)
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(isValidToken(token)).toBe(true)
    expect(TOKEN_BYTES * 8).toBeGreaterThanOrEqual(128)
  })

  test('usa crypto.getRandomValues e converte para base64url sem padding', () => {
    const fake = {
      getRandomValues(bytes) {
        bytes.fill(0xfb) // 0xfb em base64 vira "+" e "/": precisam virar "-" e "_"
        return bytes
      },
    }
    const token = generateToken(fake)
    expect(token).toBe('-_v7'.repeat(8))
    expect(token).not.toMatch(/[+/=]/)
  })

  test('não repete', () => {
    const tokens = new Set(Array.from({ length: 500 }, () => generateToken()))
    expect(tokens.size).toBe(500)
  })

  test('isValidToken recusa formato errado', () => {
    expect(isValidToken('curto')).toBe(false)
    expect(isValidToken('a'.repeat(31) + '/')).toBe(false)
    expect(isValidToken('a'.repeat(33))).toBe(false)
    expect(isValidToken(null)).toBe(false)
  })
})

describe('link e ids', () => {
  test('monta o link do convite', () => {
    expect(inviteLink('https://jota-fit.web.app', 'abc')).toBe('https://jota-fit.web.app/convite/abc')
    expect(inviteLink('http://localhost:5173/', 'abc')).toBe('http://localhost:5173/convite/abc')
  })

  test('id do vínculo', () => {
    expect(linkId('joao', 'ana')).toBe('joao_ana')
  })
})

describe('validade', () => {
  test('vence em 7 dias, com folga para relógio adiantado', () => {
    const expires = inviteExpiry(NOW)
    expect(expires).toBeLessThanOrEqual(NOW + 7 * DAY)
    expect(expires).toBeGreaterThan(NOW + 7 * DAY - 2 * 60 * 60 * 1000)
  })

  test('toMillis aceita Timestamp, Date, número e escrita pendente', () => {
    expect(toMillis({ toMillis: () => 5 })).toBe(5)
    expect(toMillis(new Date(7))).toBe(7)
    expect(toMillis(9)).toBe(9)
    expect(toMillis(null)).toBeNull()
  })

  test('isExpired', () => {
    expect(isExpired({ expiresAt: NOW - 1 }, NOW)).toBe(true)
    expect(isExpired({ expiresAt: NOW }, NOW)).toBe(true)
    expect(isExpired({ expiresAt: NOW + 1 }, NOW)).toBe(false)
    expect(isExpired({ expiresAt: null }, NOW)).toBe(false)
  })
})

describe('inviteState', () => {
  const open = { personalUid: 'joao', status: 'open', expiresAt: NOW + DAY, usedBy: null }
  const ctx = { uid: 'ana', now: NOW }

  test('aberto e válido', () => {
    expect(inviteState(open, ctx)).toBe('open')
  })
  test('não existe', () => {
    expect(inviteState(null, ctx)).toBe('missing')
  })
  test('convite do próprio personal', () => {
    expect(inviteState(open, { ...ctx, uid: 'joao' })).toBe('own')
  })
  test('já vinculado ganha de qualquer status', () => {
    expect(inviteState({ ...open, status: 'used', usedBy: 'ana' }, { ...ctx, link: { status: 'paused' } })).toBe('linked')
    expect(inviteState(open, { ...ctx, link: { status: 'active' } })).toBe('linked')
  })
  test('revogado, usado, expirado', () => {
    expect(inviteState({ ...open, status: 'revoked' }, ctx)).toBe('revoked')
    expect(inviteState({ ...open, status: 'used', usedBy: 'beto' }, ctx)).toBe('used')
    expect(inviteState({ ...open, expiresAt: NOW - 1 }, ctx)).toBe('expired')
  })
  test('status desconhecido não deixa aceitar', () => {
    expect(inviteState({ ...open, status: 'invited' }, ctx)).toBe('expired')
  })
})

describe('nota', () => {
  test('limpa espaços e valida tamanho', () => {
    expect(cleanNote('  Carla   das 7h ')).toBe('Carla das 7h')
    expect(cleanNote(undefined)).toBe('')
    expect(validateNote('x'.repeat(80))).toBeNull()
    expect(validateNote('x'.repeat(81))).toMatch(/80/)
  })
})

describe('safeNext', () => {
  test('aceita caminho interno', () => {
    expect(safeNext('/convite/abc')).toBe('/convite/abc')
    expect(safeNext('/alunos')).toBe('/alunos')
  })
  test('recusa site externo, loop no login e lixo', () => {
    expect(safeNext('//evil.com')).toBeNull()
    expect(safeNext('/\\evil.com')).toBeNull()
    expect(safeNext('https://evil.com')).toBeNull()
    expect(safeNext('/entrar')).toBeNull()
    expect(safeNext('/entrar/link')).toBeNull()
    expect(safeNext(undefined)).toBeNull()
  })
  test('recusa controles que transformam caminho interno em destino externo', () => {
    for (const candidate of ['/\t/evil.example', '/\n/evil.example', '/\r/evil.example']) {
      expect(new URL(candidate, 'https://jota-fit.web.app').origin).toBe('https://evil.example')
      expect(safeNext(candidate)).toBeNull()
    }
  })
})
