import { readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { describe, expect, test } from 'vitest'
import { loadSite } from '../../scripts/explorer/context.mjs'
import { hostingHasExplorerNoindex } from '../../scripts/explorer/seo.mjs'

const { hosting } = JSON.parse(readFileSync(new URL('../../firebase.json', import.meta.url), 'utf8'))

function headersFor(pathname) {
  const result = {}
  for (const { source, headers } of hosting.headers) {
    const exclude = source.startsWith('!')
    const pattern = exclude ? source.slice(1) : source
    if (posix.matchesGlob(pathname, pattern) === exclude) continue
    for (const { key, value } of headers) result[key.toLowerCase()] = value
  }
  return result
}

describe('firebase.json: convivencia entre Explorer e app', () => {
  test('HTML do Explorer recebe no-cache, CSP integra e X-Robots-Tag conforme site.yaml', () => {
    const site = loadSite()
    for (const path of ['/calistenia', '/calistenia/', '/calistenia/primeira-parada-de-mao/', '/calistenia/skill/parada-de-mao-livre/']) {
      const h = headersFor(path)
      expect(h['cache-control']).toBe('no-cache')
      expect(h['content-security-policy']).toContain("font-src 'self'")
      expect(h['content-security-policy']).toContain("script-src-attr 'none'")
      expect(h['content-security-policy']).toContain("media-src 'self' blob:")
      if (site.indexable) {
        expect(h['x-robots-tag']).toBeUndefined()
      } else {
        expect(h['x-robots-tag']).toMatch(/noindex/i)
      }
    }
    expect(hostingHasExplorerNoindex(hosting)).toBe(!site.indexable)
  })

  test('assets com hash do Explorer recebem cache imutavel', () => {
    for (const path of [
      '/calistenia/assets/explorer-abc123.css',
      '/calistenia/assets/track-abc123.js',
      '/calistenia/assets/fonts/dm-sans-latin-wght-normal.woff2',
    ]) {
      const h = headersFor(path)
      expect(h['cache-control']).toBe('public, max-age=31536000, immutable')
    }
  })

  test('rotas do app nao recebem X-Robots-Tag do Explorer', () => {
    for (const path of ['/', '/skills/parada-livre', '/entrar']) {
      expect(headersFor(path)['x-robots-tag']).toBeUndefined()
    }
  })
})
