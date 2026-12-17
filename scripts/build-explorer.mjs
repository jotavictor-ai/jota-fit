#!/usr/bin/env node
// Gera as páginas públicas do Explorer em dist/calistenia/ a partir do catálogo de skills (depois do vite build).
// Dono: frente GERADOR. Mantém o contrato de .agent-context/FROZEN.md.
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { rolldown } from 'rolldown'
import { ROOT, buildContext } from './explorer/context.mjs'
import { renderLayout } from './explorer/layout.mjs'
import { PAGES } from './explorer/pages/index.mjs'
import { renderRobotsTxt, renderSitemapXml, validatePagesSeo } from './explorer/seo.mjs'

export const EXPLORER_FONTS = [
  ['node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2', 'dm-sans-latin-wght-normal.woff2'],
  ['node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2', 'barlow-condensed-latin-600-normal.woff2'],
  ['node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2', 'barlow-condensed-latin-700-normal.woff2'],
]

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10)

function copyFonts(fontsDir) {
  mkdirSync(fontsDir, { recursive: true })
  const copied = []
  for (const [srcRel, destName] of EXPLORER_FONTS) {
    const src = resolve(ROOT, srcRel)
    if (!existsSync(src)) throw new Error(`Explorer: fonte não encontrada em ${srcRel}`)
    copyFileSync(src, resolve(fontsDir, destName))
    copied.push(`/calistenia/assets/fonts/${destName}`)
  }
  return copied
}

async function bundleClients(assetsDir, { previa = false } = {}) {
  const dir = resolve(ROOT, 'scripts/explorer/client')
  const files = {}
  const names = readdirSync(dir)
    .filter((file) => file.endsWith('.js'))
    .filter((file) => previa || !file.endsWith('-previa.js'))
    .sort()
  for (const name of names) {
    const bundle = await rolldown({ input: resolve(dir, name), platform: 'browser' })
    const { output } = await bundle.generate({ format: 'esm', minify: true })
    await bundle.close()
    const code = output[0].code
    const file = `${name.replace(/\.js$/, '')}-${hash(code)}.js`
    writeFileSync(resolve(assetsDir, file), code)
    files[name.replace(/\.js$/, '')] = `/calistenia/assets/${file}`
  }
  return files
}

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,])\s*/g, (match, ch) => (ch === ':' ? (match.startsWith(' ') ? ' :' : ':') : ch))
    .replace(/;}/g, '}')
    .trim()
}

function bundleStyles(assetsDir, { previa = false } = {}) {
  const dir = resolve(ROOT, 'scripts/explorer/styles')
  const parts = [readFileSync(resolve(ROOT, 'scripts/explorer/tokens.css'), 'utf8')]
  const names = readdirSync(dir)
    .filter((file) => file.endsWith('.css'))
    .filter((file) => previa || file !== 'previa.css')
    .sort()
  for (const name of names) {
    parts.push(readFileSync(resolve(dir, name), 'utf8'))
  }
  const css = minifyCss(parts.join('\n'))
  const file = `explorer-${hash(css)}.css`
  writeFileSync(resolve(assetsDir, file), css)
  return `/calistenia/assets/${file}`
}

export async function buildExplorer({ distDir = resolve(ROOT, 'dist'), site, catalog, env = process.env } = {}) {
  const dist = resolve(distDir)
  const out = resolve(dist, 'calistenia')
  const assetsDir = resolve(out, 'assets')
  const fontsDir = resolve(assetsDir, 'fonts')

  const ctx = buildContext({ site, catalog, env })
  rmSync(out, { recursive: true, force: true })
  mkdirSync(assetsDir, { recursive: true })

  const fonts = copyFonts(fontsDir)
  const scripts = await bundleClients(assetsDir, ctx)
  const style = bundleStyles(assetsDir, ctx)
  ctx.assets = { scripts, style, fonts }

  const pages = []
  for (const mod of PAGES) {
    for (const item of mod.render(ctx)) pages.push(item)
  }

  validatePagesSeo(pages)

  for (const item of pages) {
    const target = resolve(dist, `.${item.path}`, 'index.html')
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, renderLayout(ctx, item))
  }

  const sitemapPath = resolve(out, 'sitemap.xml')
  writeFileSync(sitemapPath, renderSitemapXml(ctx, pages))

  const robotsPath = resolve(dist, 'robots.txt')
  writeFileSync(robotsPath, renderRobotsTxt(ctx))

  return { dist, out, pages, assets: ctx.assets, ctx, sitemapPath, robotsPath }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isMain) {
  const distArg = process.argv[2] ? resolve(process.argv[2]) : resolve(ROOT, 'dist')
  const result = await buildExplorer({ distDir: distArg })
  console.log(`Explorer: ${result.pages.length} páginas em ${result.out}`)
}
