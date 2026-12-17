import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { buildExplorer } from '../../scripts/build-explorer.mjs'
import { loadCatalog, loadSite } from '../../scripts/explorer/context.mjs'
import {
  VIDEO_UPLOAD_DATE,
  applyIndexableToHosting,
  hostingHasExplorerNoindex,
  renderRobotsTxt,
} from '../../scripts/explorer/seo.mjs'

function extractJsonLd(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((match) => JSON.parse(match[1]))
}

function readPage(dist, pathname) {
  return readFileSync(join(dist, `.${pathname}`, 'index.html'), 'utf8')
}

function withTempDist(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'jotafit-explorer-'))
  return Promise.resolve().then(() => fn(dir)).finally(() => rmSync(dir, { recursive: true, force: true }))
}

describe('gerador Explorer: SEO, sitemap, JSON-LD e interruptor indexable', () => {
  test('indexable: false gera noindex, robots sem sitemap, X-Robots-Tag e sitemap so com 15 paginas de valor', async () => {
    await withTempDist(async (dir) => {
      const site = { ...loadSite(), indexable: false }
      const result = await buildExplorer({ distDir: dir, site, env: {} })

      // 16 páginas de conteúdo + a de "não encontrado".
      expect(result.pages).toHaveLength(17)

      // 3 fontes copiadas
      for (const file of [
        'dm-sans-latin-wght-normal.woff2',
        'barlow-condensed-latin-600-normal.woff2',
        'barlow-condensed-latin-700-normal.woff2',
      ]) {
        expect(existsSync(join(dir, 'calistenia/assets/fonts', file))).toBe(true)
      }

      const titles = new Set()
      const descriptions = new Set()
      let videoSchemaCount = 0

      for (const page of result.pages) {
        const html = readPage(dir, page.path)
        expect(html).toContain('<html lang="pt-BR">')
        expect(html).toContain('<meta name="robots" content="noindex,nofollow">')
        expect(html).toContain(`<link rel="canonical" href="${result.ctx.absolute(page.path)}">`)
        expect(html).toContain('<meta name="theme-color" content="#0c0c0e">')
        expect(html).toContain('<link rel="preload" href="/calistenia/assets/fonts/dm-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>')
        expect(html).toContain('Conteúdo educativo, igual para todos. Não substitui acompanhamento profissional.')
        expect(html).toContain('href="/calistenia/sobre/"')
        expect(html).not.toContain('data-measurement-project=')

        const title = html.match(/<title>([^<]+)<\/title>/)?.[1]
        const desc = html.match(/<meta name="description" content="([^"]+)">/)?.[1]
        expect(title).toBeTruthy()
        expect(desc).toBeTruthy()
        expect(titles.has(title)).toBe(false)
        expect(descriptions.has(desc)).toBe(false)
        titles.add(title)
        descriptions.add(desc)

        const schemas = extractJsonLd(html)
        const types = schemas.map((item) => item['@type'])
        if (page.pageKey === 'inicio') {
          expect(types).not.toContain('BreadcrumbList')
        } else {
          expect(types).toContain('BreadcrumbList')
          const crumb = schemas.find((item) => item['@type'] === 'BreadcrumbList')
          for (const el of crumb.itemListElement) {
            expect(el.item).toMatch(/^https:\/\/jota-fit\.web\.app\/calistenia\//)
            expect(html).toContain(el.name)
          }
        }

        if (page.pageKey === 'sobre') {
          const person = schemas.find((item) => item['@type'] === 'Person')
          expect(person?.name).toBe('João Victor')
          expect(html).toContain('João Victor')
          expect(html).toContain('react-body-highlighter')
          expect(html).toContain('MIT')
          // Linguagem de gente na página sobre (sem jargão técnico): diz o que fica no aparelho e quando vai para a conta.
          expect(html).toContain('o navegador guarda só duas coisas')
          expect(html).not.toContain('localStorage')
          expect(html).not.toMatch(/\bCREF\b/i)
          expect(html).not.toMatch(/\brevisor\b/i)
          expect(html).not.toMatch(/<img\b/i)
        }

        const video = schemas.find((item) => item['@type'] === 'VideoObject')
        if (page.pageKey === 'skill-parada-de-mao-livre') {
          expect(video).toBeUndefined()
          expect(html).not.toContain('<video')
          expect(html).toContain('Cada corpo tem seu tempo.')
        } else if (page.pageKey.startsWith('skill-')) {
          expect(video).toBeDefined()
          expect(video.thumbnailUrl).toMatch(/^https:\/\/jota-fit\.web\.app\/media\/skills\/.+\.jpg$/)
          expect(video.contentUrl).toMatch(/^https:\/\/jota-fit\.web\.app\/media\/skills\/.+\.mp4$/)
          expect(video.uploadDate).toBe(VIDEO_UPLOAD_DATE)
          expect(html).toContain('data-loop-src="/media/skills/')
          expect(html).toContain('preload="none"')
          expect(html).not.toMatch(/<video class="jf-gen-loop-video"[^>]*\ssrc="/)
          videoSchemaCount += 1
        }

        if (page.pageKey !== 'teste') {
          expect(html).not.toMatch(/\bCREF\b/i)
          expect(html).not.toContain('—')
          expect(html).not.toContain('–')
        }
      }

      expect(videoSchemaCount).toBe(9)

      // Sitemap: 15 páginas de valor (sobre fora)
      const sitemap = readFileSync(result.sitemapPath, 'utf8')
      const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
      expect(locs).toHaveLength(15)
      expect(locs).toContain('https://jota-fit.web.app/calistenia/')
      expect(locs).toContain('https://jota-fit.web.app/calistenia/primeira-parada-de-mao/')
      expect(locs).toContain('https://jota-fit.web.app/calistenia/descubra-seu-degrau/')
      expect(locs).toContain('https://jota-fit.web.app/calistenia/trilha/empurrar-para-cima/')
      expect(locs).toContain('https://jota-fit.web.app/calistenia/musculo/ombros/')
      expect(locs).not.toContain('https://jota-fit.web.app/calistenia/sobre/')

      // robots.txt sem sitemap quando indexable = false e sem bloquear app/IA
      const robots = readFileSync(result.robotsPath, 'utf8')
      expect(robots).toBe(renderRobotsTxt(result.ctx))
      expect(robots).not.toContain('Sitemap:')
      expect(robots).not.toMatch(/Disallow:/i)
      expect(robots).toContain('Allow: /')

      // public/robots.txt em sincronia com site.yaml atual (indexable: false)
      const publicRobots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8')
      expect(publicRobots).toBe(robots)

      // firebase.json de produção está com o Google ligado (sem X-Robots-Tag), mas applyIndexableToHosting volta a
      // exigir noindex quando indexable = false.
      const firebaseJson = JSON.parse(readFileSync(new URL('../../firebase.json', import.meta.url), 'utf8'))
      expect(hostingHasExplorerNoindex(firebaseJson.hosting)).toBe(false)
      expect(hostingHasExplorerNoindex(applyIndexableToHosting(firebaseJson.hosting, result.ctx))).toBe(true)
    })
  })

  test('virar indexable para true troca meta robots, adiciona Sitemap no robots.txt e remove X-Robots-Tag do hosting', async () => {
    await withTempDist(async (dir) => {
      const site = { ...loadSite(), indexable: true }
      const result = await buildExplorer({ distDir: dir, site, env: {} })

      for (const page of result.pages) {
        const html = readPage(dir, page.path)
        if (page.pageKey === 'nao-encontrado') {
          // A página de "não encontrado" nunca vai para o Google, nem com o interruptor ligado.
          expect(html).toContain('<meta name="robots" content="noindex,nofollow">')
          continue
        }
        expect(html).toContain('<meta name="robots" content="index,follow">')
        expect(html).not.toContain('noindex')
      }
      expect(readFileSync(result.sitemapPath, 'utf8')).not.toContain('nao-encontrado')

      const robots = readFileSync(result.robotsPath, 'utf8')
      expect(robots).toContain('Allow: /')
      expect(robots).toContain('Sitemap: https://jota-fit.web.app/calistenia/sitemap.xml')
      expect(robots).not.toMatch(/Disallow:/i)

      const firebaseJson = JSON.parse(readFileSync(new URL('../../firebase.json', import.meta.url), 'utf8'))
      const updatedHosting = applyIndexableToHosting(firebaseJson.hosting, result.ctx)
      expect(hostingHasExplorerNoindex(updatedHosting)).toBe(false)
    })
  })

  test('contratos das paginas: escada do hub, apoio, filtro, CTA /skills/<id> e figura poseSvg', async () => {
    await withTempDist(async (dir) => {
      // As 10 publicáveis já têm pose real no catálogo (frente das figuras, integrada pela A.N.A.).
      const catalogWithPose = loadCatalog()
      expect(catalogWithPose.skills.filter((skill) => skill.publishable && skill.pose)).toHaveLength(10)
      const result = await buildExplorer({ distDir: dir, catalog: catalogWithPose, env: {} })

      // Apenas 10 paginas de skill
      expect(result.pages.filter((p) => p.pageKey.startsWith('skill-'))).toHaveLength(10)
      expect(existsSync(join(dir, 'calistenia/skill/barra'))).toBe(false)
      expect(existsSync(join(dir, 'skills'))).toBe(false)

      // Home: um [data-filter-scope], 10 cartoes e [data-filter-empty] hidden
      const home = readPage(dir, '/calistenia/')
      expect(home.match(/data-filter-scope/g)).toHaveLength(1)
      expect(home.match(/data-skill-card="/g)).toHaveLength(10)
      expect(home).toMatch(/data-filter-empty\s+hidden/)
      expect(home).toContain('class="jf-pose jf-pose--conquistada"')

      // Hub: 9 degraus na escada, Comece aqui, degrau sem pagina sem link, ramos de apoio
      const hub = readPage(dir, '/calistenia/primeira-parada-de-mao/')
      expect(hub.match(/data-step-reveal/g)).toHaveLength(9)
      expect(hub).toContain('Comece aqui')
      expect(hub).toContain('Força de ombro (pikes)')
      expect(hub).toContain('Primeira inversão')
      expect(hub).toContain('Parada de cabeça')
      expect(hub).toContain('Pike com as mãos no alto')
      // flexao-inclinada aparece na escada, sem <a>
      expect(hub).toContain('Flexão com as mãos no alto')
      expect(hub).not.toMatch(/href="[^"]*flexao-inclinada/)

      // Skill: poseSvg grande + CTA para /skills/<id>
      const skillHtml = readPage(dir, '/calistenia/skill/parada-de-mao-livre/')
      expect(skillHtml).toContain('class="jf-pose jf-pose--conquistada"')
      expect(skillHtml).toContain('Parada de mão livre vista de lado')
      expect(skillHtml).toContain('data-cta href="/skills/parada-livre"')

      // Trilha: 24 degraus, link so nos 10 publicaveis
      const trailHtml = readPage(dir, '/calistenia/trilha/empurrar-para-cima/')
      expect(trailHtml.match(/class="jf-gen-trail-item"/g)).toHaveLength(24)
      expect(trailHtml.match(/href="\/calistenia\/skill\//g)).toHaveLength(10)

      // Musculo: selected ombros e um [data-filter-scope]
      const muscleHtml = readPage(dir, '/calistenia/musculo/ombros/')
      expect(muscleHtml.match(/data-filter-scope/g)).toHaveLength(1)
      expect(muscleHtml).toMatch(/data-muscle-option="front-deltoids"[^>]*aria-pressed="true"/)
      expect(muscleHtml.match(/data-skill-card="/g)).toHaveLength(10)
      expect(muscleHtml).toMatch(/data-filter-empty\s+hidden/)
    })
  })
})
