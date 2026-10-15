#!/usr/bin/env node
// Gera os PNGs do PWA a partir do monograma JF em SVG. Rodar: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'

const BLACK = '#0c0c0e'
const GOLD = '#f6b631' // = --primary (41 92% 58%)
const LETTERS = `
  <path d="M202 150H250V300A62 62 0 0 1 126 300V280H174V300A14 14 0 0 0 202 300Z"/>
  <path d="M274 150H386V198H322V236H366V280H322V362H274Z"/>`

// `scale` encolhe o monograma em volta do centro (zona segura do ícone maskable).
function svg({ radius = 0, scale = 1 } = {}) {
  const t = 256 * (1 - scale)
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${radius}" fill="${BLACK}"/>
  <g fill="${GOLD}" transform="translate(${t} ${t}) scale(${scale})">${LETTERS}</g>
</svg>`)
}

const outDir = resolve(import.meta.dirname, '../public/icons')
mkdirSync(outDir, { recursive: true })

const targets = [
  { file: 'pwa-192.png', size: 192, source: svg() },
  { file: 'pwa-512.png', size: 512, source: svg() },
  { file: 'maskable-512.png', size: 512, source: svg({ scale: 0.82 }) },
  { file: 'apple-touch-icon.png', size: 180, source: svg({ scale: 0.92 }) },
]

for (const { file, size, source } of targets) {
  const png = await sharp(source, { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer()
  writeFileSync(resolve(outDir, file), png)
  console.log(`public/icons/${file} (${size}px)`)
}
