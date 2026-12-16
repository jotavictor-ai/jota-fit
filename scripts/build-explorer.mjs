#!/usr/bin/env node
// Gera as páginas públicas do Explorer em dist/calistenia/ a partir do catálogo de skills (depois do vite build).
// FUNDAÇÃO (A.N.A.): esqueleto que já funciona de ponta a ponta. A frente do gerador é dona deste arquivo
// e o melhora (layout final, SEO, sitemap, robots, medição), mantendo o contrato de .agent-context/FROZEN.md:
// cada página é um módulo com render(ctx) => [Page]; scripts de página em scripts/explorer/client/*.js
// (empacotados aqui) e estilos em scripts/explorer/styles/*.css (juntados aqui, depois de tokens.css).
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { rolldown } from 'rolldown'
import { ROOT, buildContext } from './explorer/context.mjs'
import { renderLayout } from './explorer/layout.mjs'
import { PAGES } from './explorer/pages/index.mjs'

const DIST = resolve(process.argv[2] ?? resolve(ROOT, 'dist'))
const OUT = resolve(DIST, 'calistenia')
const ASSETS = resolve(OUT, 'assets')
const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10)

async function bundleClients() {
  const dir = resolve(ROOT, 'scripts/explorer/client')
  const files = {}
  for (const name of readdirSync(dir).filter((file) => file.endsWith('.js')).sort()) {
    const bundle = await rolldown({ input: resolve(dir, name), platform: 'browser' })
    const { output } = await bundle.generate({ format: 'esm', minify: true })
    await bundle.close()
    const code = output[0].code
    const file = `${name.replace(/\.js$/, '')}-${hash(code)}.js`
    writeFileSync(resolve(ASSETS, file), code)
    files[name.replace(/\.js$/, '')] = `/calistenia/assets/${file}`
  }
  return files
}

function bundleStyles() {
  const dir = resolve(ROOT, 'scripts/explorer/styles')
  const parts = [readFileSync(resolve(ROOT, 'scripts/explorer/tokens.css'), 'utf8')]
  for (const name of readdirSync(dir).filter((file) => file.endsWith('.css')).sort()) parts.push(readFileSync(resolve(dir, name), 'utf8'))
  const css = parts.join('\n')
  const file = `explorer-${hash(css)}.css`
  writeFileSync(resolve(ASSETS, file), css)
  return `/calistenia/assets/${file}`
}

const ctx = buildContext()
rmSync(OUT, { recursive: true, force: true })
mkdirSync(ASSETS, { recursive: true })
ctx.assets = { scripts: await bundleClients(), style: bundleStyles() }

const written = []
for (const page of PAGES) {
  for (const item of page.render(ctx)) {
    const target = resolve(DIST, `.${item.path}`, 'index.html')
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, renderLayout(ctx, item))
    written.push(item.path)
  }
}
if (new Set(written).size !== written.length) throw new Error('Explorer: duas páginas no mesmo caminho')
if (written.some((path) => !path.startsWith('/calistenia/'))) throw new Error('Explorer: página fora de /calistenia/')
console.log(`Explorer: ${written.length} páginas em ${OUT}`)
