// Cartões de compartilhamento (og:image, 1200x630) das páginas do Explorer: o que aparece quando o link é colado
// no WhatsApp, no Instagram ou numa busca. Preto e ouro, as fontes do site, figura de pose da página e o título dela.
// Rodar à mão depois de mudar título ou pose (os PNG ficam no git; o build não depende de navegador):
//   npm run build && JF_PLAYWRIGHT=<pasta do pacote playwright> node scripts/explorer/og-cards.mjs
// Saída: public/media/og/<pageKey>.jpg (servido em /media/og/...). O layout usa o arquivo se ele existir.
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { renderPoseSvg } from '../../src/lib/pose/render.js'

const { chromium } = await import(process.env.JF_PLAYWRIGHT ? join(process.env.JF_PLAYWRIGHT, 'index.mjs') : 'playwright')
const ROOT = resolve(import.meta.dirname, '../..')
const DIST = join(ROOT, 'dist/calistenia')
const OUT = join(ROOT, 'public/media/og')
const catalog = JSON.parse(readFileSync(join(ROOT, 'public/catalog/skills.v1.json'), 'utf8'))
const site = await import('./context.mjs').then((m) => m.buildContext({ env: {} }).site)
const skillsById = new Map(catalog.skills.map((skill) => [skill.id, skill]))
const skillBySlug = new Map(Object.entries(site.slugs ?? {}).map(([id, slug]) => [slug, id]))

// Pose de cada página que não é de skill.
const PAGE_POSE = {
  inicio: 'parada-livre',
  hub: 'parada-livre',
  teste: 'chute-parada',
  sobre: 'parada-livre',
  'trilha-empurrar-para-cima': 'parada-parede-barriga',
  'musculo-ombros': 'flexao-pike',
}
const EYEBROW = {
  inicio: 'Do zero à parada de mão',
  hub: 'A escada, degrau por degrau',
  teste: 'Teste de 1 minuto',
  sobre: 'Conteúdo educativo, igual para todos',
  'trilha-empurrar-para-cima': 'Trilha completa',
  'musculo-ombros': 'Skills por músculo',
}

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const tokens = readFileSync(join(ROOT, 'scripts/explorer/tokens.css'), 'utf8').replaceAll("url('/calistenia/assets/fonts/", "url('./assets/fonts/")

function cardHtml({ title, eyebrow, poseSvg }) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${tokens}
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: var(--jf-bg); }
.card { position: relative; width: 1200px; height: 630px; display: grid; grid-template-columns: 1fr 520px; align-items: center;
  background: radial-gradient(60% 85% at 78% 50%, hsl(41 70% 22% / 0.55), transparent 70%), var(--jf-bg); }
.text { padding: 0 0 0 84px; display: flex; flex-direction: column; gap: 22px; }
.rule { width: 64px; height: 5px; border-radius: 3px; background: linear-gradient(90deg, var(--jf-gold), var(--jf-gold-strong, var(--jf-gold))); }
.eyebrow { font: 600 26px/1 var(--jf-font-sans); letter-spacing: 0.14em; text-transform: uppercase; color: var(--jf-gold); white-space: nowrap; }
h1 { font: 700 104px/0.92 var(--jf-font-display); text-transform: uppercase; color: var(--jf-ink, #f6f3ec); margin: 0; text-wrap: balance; letter-spacing: -0.005em; }
.brand { position: absolute; left: 84px; bottom: 56px; font: 600 26px/1 var(--jf-font-sans); color: var(--jf-muted); letter-spacing: 0.02em; }
.brand b { color: var(--jf-gold); font-weight: 700; }
.pose { width: 470px; height: 470px; }
.pose svg { width: 100%; height: 100%; }
</style></head><body><div class="card"><div class="text"><div class="rule"></div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1></div>
<div class="pose">${poseSvg}</div><div class="brand"><b>JotaFit</b> · Mapa da Calistenia</div></div></body></html>`
}

function pagesFromDist(dir, base = '') {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...pagesFromDist(full, `${base}${name}/`))
    else if (name === 'index.html') out.push({ rel: base, html: readFileSync(full, 'utf8') })
  }
  return out
}

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.JF_CHROME || undefined, args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
const tmp = join(DIST, '_og-card.html')
let count = 0
try {
  for (const { rel, html } of pagesFromDist(DIST)) {
    const pageKey = html.match(/data-page="([^"]*)"/)?.[1]
    if (!pageKey || pageKey === 'nao-encontrado') continue
    const h1 = html.match(/<h1[^>]*>([^<]*)</)?.[1]?.trim()
    const skillSlug = rel.startsWith('skill/') ? rel.split('/')[1] : null
    const skillId = skillSlug ? skillBySlug.get(skillSlug) : PAGE_POSE[pageKey]
    const skill = skillsById.get(skillId)
    if (!h1 || !skill?.pose) throw new Error(`Sem título ou pose para ${rel || 'inicio'} (${pageKey})`)
    const eyebrow = skillSlug ? `Nível ${skill.tier} · parada de mão` : EYEBROW[pageKey] ?? 'Calistenia'
    const poseSvg = renderPoseSvg(skill.pose, { state: 'conquistada', title: skill.pose.alt, idSuffix: 'og' })
    writeFileSync(tmp, cardHtml({ title: h1.replace(/&#39;/g, "'").replace(/&amp;/g, '&'), eyebrow, poseSvg }))
    await page.goto(`file://${tmp}`)
    await page.evaluate(() => globalThis.document.fonts.ready)
    const shot = await page.screenshot({ type: 'png' })
    await sharp(shot).jpeg({ quality: 86, mozjpeg: true }).toFile(join(OUT, `${pageKey}.jpg`))
    count++
  }
} finally {
  rmSync(tmp, { force: true })
  await browser.close()
}
console.log(`${count} cartões em ${OUT}`)
