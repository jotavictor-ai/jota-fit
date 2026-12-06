import { describe, expect, it } from 'vitest'
import { shouldOfferInstall } from './pwa-install'

const day = 24 * 60 * 60 * 1000
const now = Date.UTC(2026, 11, 6)
const eligible = { hasAction: true, installed: false, method: 'native', dismissedAt: 0, now }

describe('oferta de instalação no aparelho', () => {
  it('espera uma ação de valor mesmo quando o navegador já oferece instalação', () => {
    expect(shouldOfferInstall({ ...eligible, hasAction: false })).toBe(false)
  })

  it('oferece depois da ação com o prompt nativo ou com as instruções do iPhone', () => {
    for (const method of ['native', 'ios']) expect(shouldOfferInstall({ ...eligible, method })).toBe(true)
    expect(shouldOfferInstall({ ...eligible, method: null })).toBe(false)
  })

  it('oculta a oferta no app instalado', () => {
    expect(shouldOfferInstall({ ...eligible, installed: true })).toBe(false)
  })

  it('respeita 14 dias completos desde a dispensa, mesmo com outra ação', () => {
    const dismissedAt = now - 14 * day
    expect(shouldOfferInstall({ ...eligible, dismissedAt: dismissedAt + 1 })).toBe(false)
    expect(shouldOfferInstall({ ...eligible, dismissedAt })).toBe(true)
    expect(shouldOfferInstall({ ...eligible, dismissedAt: now + day })).toBe(false)
  })
})
