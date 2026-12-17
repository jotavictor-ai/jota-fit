// Testes da prévia do muscle up (EXPLORER_PREVIA=1): isolamento byte a byte de produção, vários hubs, CTA absoluto e teste.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { buildExplorer } from '../../scripts/build-explorer.mjs'
import { ROOT, buildContext } from '../../scripts/explorer/context.mjs'

const MUSCLE_UP_SLUGS = {
  'dead-hang': 'pendurado-na-barra',
  'barra-escapular': 'barra-escapular',
  'barra-negativa': 'descida-da-barra',
  barra: 'barra-fixa',
  'barra-10': '10-barras',
  'barra-explosiva-elastico': 'barra-explosiva-com-elastico',
  'barra-explosiva': 'barra-explosiva',
  'balanco-barra': 'balanco-na-barra',
  'balanco-impulso': 'balanco-com-impulso',
  'peito-acima-barra': 'passar-o-peito-da-barra',
  'transicao-pendulo': 'transicao-em-pendulo',
  'dip-barra-reta': 'paralela-na-barra-reta',
  'muscle-up': 'muscle-up',
}

function withTempDist(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'jotafit-previa-'))
  return Promise.resolve().then(() => fn(dir)).finally(() => rmSync(dir, { recursive: true, force: true }))
}

function listFilesRecursive(baseDir, current = baseDir) {
  const files = []
  for (const name of readdirSync(current).sort()) {
    const full = join(current, name)
    if (statSync(full).isDirectory()) files.push(...listFilesRecursive(baseDir, full))
    else files.push(relative(baseDir, full))
  }
  return files
}

function readPage(dist, pathname) {
  return readFileSync(join(dist, `.${pathname}`, 'index.html'), 'utf8')
}

describe('G1: interruptor EXPLORER_PREVIA=1 e paridade byte a byte de produção', () => {
  test('sem EXPLORER_PREVIA, dist/calistenia e robots.txt saem idênticos byte a byte ao baseline da main', async () => {
    const baselineCalistenia = resolve(ROOT, '.agent-context/baseline-dist/calistenia')
    const baselineRobots = resolve(ROOT, '.agent-context/baseline-dist/robots.txt')
    await withTempDist(async (dir) => {
      const result = await buildExplorer({ distDir: dir, env: {} })
      expect(result.ctx.previa).toBe(false)
      expect(result.ctx.hubs).toHaveLength(1)
      expect(result.ctx.publishable).toHaveLength(10)
      expect(result.ctx.indexable).toBe(true)
      expect(result.pages).toHaveLength(17)

      if (existsSync(baselineCalistenia)) {
        const expectedFiles = listFilesRecursive(baselineCalistenia)
        const actualFiles = listFilesRecursive(result.out)
        expect(actualFiles).toEqual(expectedFiles)
        for (const rel of expectedFiles) {
          const expectedBuf = readFileSync(join(baselineCalistenia, rel))
          const actualBuf = readFileSync(join(result.out, rel))
          expect(actualBuf.equals(expectedBuf), `diferença em calistenia/${rel}`).toBe(true)
        }
        expect(readFileSync(result.robotsPath).equals(readFileSync(baselineRobots))).toBe(true)
      }
    })
  })

  test('com EXPLORER_PREVIA=1, contexto soma hubs, slugs, trilha, músculo e força noindex + medição desligada', () => {
    const env = {
      EXPLORER_PREVIA: '1',
      VITE_FIREBASE_PROJECT_ID: 'proj-teste',
      VITE_FIREBASE_API_KEY: 'key-teste',
    }
    const ctx = buildContext({ env })
    expect(ctx.previa).toBe(true)
    expect(ctx.indexable).toBe(false)
    expect(ctx.measurement).toBeNull()
    expect(ctx.hubs.map((h) => [h.pageKey, h.slug, h.goal])).toEqual([
      ['hub', 'primeira-parada-de-mao', 'parada-livre'],
      ['hub-muscle-up', 'primeiro-muscle-up', 'muscle-up'],
    ])
    expect(ctx.publishable).toHaveLength(23)
    for (const [id, slug] of Object.entries(MUSCLE_UP_SLUGS)) {
      expect(ctx.skillPath(id)).toBe(`/calistenia/skill/${slug}/`)
      expect(ctx.hubForSkill(id).pageKey).toBe('hub-muscle-up')
    }
    expect(ctx.hubForSkill('parada-livre').pageKey).toBe('hub')
    expect(ctx.hubForSkill('pike-inclinada').pageKey).toBe('hub')
    expect(ctx.site.trails.map((t) => t.slug)).toEqual(['empurrar-para-cima', 'puxar-na-vertical'])
    const costas = ctx.site.muscles.find((m) => m.slug === 'costas')
    expect(costas).toEqual({
      slug: 'costas',
      label: 'Costas',
      regions: ['upper-back', 'trapezius', 'lower-back'],
    })
    expect(ctx.hubForMuscle(costas).pageKey).toBe('hub-muscle-up')
    expect(ctx.hubForMuscle(ctx.site.muscles.find((m) => m.slug === 'ombros')).pageKey).toBe('hub')
  })

  test('build com EXPLORER_PREVIA=1 gera páginas novas todas com noindex e nenhuma no sitemap', async () => {
    await withTempDist(async (dir) => {
      const result = await buildExplorer({
        distDir: dir,
        env: {
          EXPLORER_PREVIA: '1',
          VITE_FIREBASE_PROJECT_ID: 'proj-teste',
          VITE_FIREBASE_API_KEY: 'key-teste',
        },
      })

      const pageKeys = new Set(result.pages.map((p) => p.pageKey))
      expect(pageKeys.has('trilha-puxar-na-vertical')).toBe(true)
      expect(pageKeys.has('musculo-costas')).toBe(true)
      for (const slug of Object.values(MUSCLE_UP_SLUGS)) {
        expect(pageKeys.has(`skill-${slug}`), `skill-${slug}`).toBe(true)
      }

      for (const page of result.pages) {
        const html = readPage(dir, page.path)
        expect(html, page.path).toContain('<meta name="robots" content="noindex,nofollow">')
        expect(html, page.path).not.toContain('data-measurement-project=')
      }

      const robots = readFileSync(result.robotsPath, 'utf8')
      expect(robots).not.toContain('Sitemap:')

      const sitemap = readFileSync(result.sitemapPath, 'utf8')
      const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
      expect(locs).toHaveLength(15)
      expect(sitemap).not.toContain('primeiro-muscle-up')
      expect(sitemap).not.toContain('puxar-na-vertical')
      expect(sitemap).not.toContain('musculo/costas')
      for (const slug of Object.values(MUSCLE_UP_SLUGS)) {
        expect(sitemap).not.toContain(`/skill/${slug}/`)
      }
    })
  })
})
