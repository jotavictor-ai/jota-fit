// Testes da prévia do muscle up (EXPLORER_PREVIA=1): isolamento byte a byte de produção, vários hubs, CTA absoluto e teste.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { buildExplorer } from '../../scripts/build-explorer.mjs'
import { ROOT, buildContext } from '../../scripts/explorer/context.mjs'
import { resolveGoalHub } from '../../scripts/explorer/client/quiz-previa.js'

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
      expect(result.pages).toHaveLength(33) // 17 produção + 16 prévia (1 hub + 13 skills + 1 trilha + 1 músculo)
      expect(pageKeys.has('hub-muscle-up')).toBe(true)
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

describe('G2: vários hubs sem texto fixo de parada de mão nas páginas do muscle up', () => {
  test('home exibe as duas conquistas, hub-muscle-up tem 21 degraus (13 com link, 8 apoios sem link) e zero texto fixo de parada de mão', async () => {
    await withTempDist(async (dir) => {
      const result = await buildExplorer({ distDir: dir, env: { EXPLORER_PREVIA: '1' } })

      // Home: duas conquistas e 23 cartões publicáveis
      const home = readPage(dir, '/calistenia/')
      expect(home).toContain('data-conquest-card="primeira-parada-de-mao"')
      expect(home).toContain('data-conquest-card="primeiro-muscle-up"')
      expect(home).toContain('Primeira parada de mão')
      expect(home).toContain('Primeiro muscle up')
      expect(home.match(/data-skill-card="/g)).toHaveLength(23)
      expect(home).toContain('href="/calistenia/musculo/ombros/"')
      expect(home).toContain('href="/calistenia/musculo/costas/"')

      // Hub do muscle up: pageKey hub-muscle-up, 21 degraus na escada, 13 links, 8 apoios sem link com pose
      const hubMu = readPage(dir, '/calistenia/primeiro-muscle-up/')
      expect(hubMu).toContain('data-page="hub-muscle-up"')
      expect(hubMu.match(/data-step-reveal/g)).toHaveLength(21)
      expect(hubMu.match(/class="jf-card jf-gen-step-card jf-gen-step-card--link"/g)).toHaveLength(13)
      expect(hubMu.match(/class="jf-card jf-gen-step-card jf-gen-step-card--plain"/g)).toHaveLength(8)
      expect(hubMu).toContain('Remada inclinada na barra alta')
      expect(hubMu).toContain('Remada australiana')
      expect(hubMu).toContain('Elevação de joelhos na barra')
      expect(hubMu).toContain('Paralela')
      expect(hubMu).not.toMatch(/href="[^"]*remada-/)
      expect(hubMu).not.toMatch(/href="[^"]*paralela\/"/)

      // Conteúdo principal (<main>) de todas as páginas do muscle up não pode mencionar "parada de mão"
      const muscleUpPages = [
        '/calistenia/primeiro-muscle-up/',
        '/calistenia/trilha/puxar-na-vertical/',
        ...Object.values(MUSCLE_UP_SLUGS).map((slug) => `/calistenia/skill/${slug}/`),
      ]
      for (const pagePath of muscleUpPages) {
        const html = readPage(dir, pagePath)
        const mainHtml = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? ''
        expect(mainHtml.toLowerCase(), pagePath).not.toContain('parada de mão')
        expect(html, pagePath).not.toContain('—')
        expect(html, pagePath).not.toContain('–')
      }

      // Páginas de skill do muscle up apontam breadcrumb e retorno para o hub do muscle up
      const muSkill = readPage(dir, '/calistenia/skill/muscle-up/')
      expect(muSkill).toContain('Voltar para Primeiro muscle up')
      expect(muSkill).toContain('href="/calistenia/primeiro-muscle-up/"')
      expect(muSkill).toContain('Ver mais skills de Costas')
      expect(muSkill).toContain('class="jf-pose jf-pose--conquistada"')

      // Skill sem equipment cadastrado não renderiza bloco Equipamento vazio
      const peitoSkill = readPage(dir, '/calistenia/skill/passar-o-peito-da-barra/')
      expect(peitoSkill).not.toContain('<h3>Equipamento</h3>')
      expect(peitoSkill).toContain('Músculos trabalhados')

      // Trilha e músculo novos apontam para o hub do muscle up
      const trailMu = readPage(dir, '/calistenia/trilha/puxar-na-vertical/')
      expect(trailMu).toContain('Ver escada do muscle up')
      expect(trailMu.match(/class="jf-gen-trail-item"/g)).toHaveLength(21)
      expect(trailMu.match(/href="\/calistenia\/skill\//g)).toHaveLength(13)

      const muscleCostas = readPage(dir, '/calistenia/musculo/costas/')
      const muscleCostasHero = muscleCostas.match(/<section class="jf-gen-page-hero[\s\S]*?<\/section>/i)?.[0] ?? ''
      expect(muscleCostasHero).toContain('Ver escada do muscle up')
      expect(muscleCostasHero.toLowerCase()).not.toContain('parada de mão')
      expect(muscleCostas).toContain('costas, trapézio e lombar')
      expect(muscleCostas).toMatch(/data-muscle-option="upper-back"[^>]*aria-pressed="true"/)
      expect(muscleCostas).not.toContain('—')
      expect(muscleCostas).not.toContain('–')

      // Sobre e Não encontrado trazem as duas escadas na prévia
      const about = readPage(dir, '/calistenia/sobre/')
      expect(about).toContain('href="/calistenia/primeira-parada-de-mao/"')
      expect(about).toContain('href="/calistenia/primeiro-muscle-up/"')

      const notFound = readPage(dir, '/calistenia/nao-encontrado/')
      expect(notFound).toContain('href="/calistenia/primeira-parada-de-mao/"')
      expect(notFound).toContain('href="/calistenia/primeiro-muscle-up/"')

      // Navegação global destaca o hub ativo com aria-current
      expect(hubMu).toMatch(/href="\/calistenia\/primeiro-muscle-up\/"[^>]*aria-current="page"/)
      const hubHs = readPage(dir, '/calistenia/primeira-parada-de-mao/')
      expect(hubHs).toMatch(/href="\/calistenia\/primeira-parada-de-mao\/"[^>]*aria-current="page"/)
      expect(result.pages.find((p) => p.pageKey === 'hub-muscle-up')?.path).toBe('/calistenia/primeiro-muscle-up/')
    })
  })
})

describe('G3: botão para o app aponta para produção na prévia e fica relativo sem a variável', () => {
  test('sem EXPLORER_PREVIA, CTAs usam caminho relativo /skills/<id>', async () => {
    const ctx = buildContext({ env: {} })
    expect(ctx.appSkillHref('parada-livre')).toBe('/skills/parada-livre')
    expect(ctx.appSkillHref('muscle-up')).toBe('/skills/muscle-up')

    await withTempDist(async (dir) => {
      await buildExplorer({ distDir: dir, env: {} })
      expect(readPage(dir, '/calistenia/primeira-parada-de-mao/')).toContain('data-cta href="/skills/parada-livre"')
      expect(readPage(dir, '/calistenia/skill/parada-de-mao-livre/')).toContain('data-cta href="/skills/parada-livre"')
      const quiz = readPage(dir, '/calistenia/descubra-seu-degrau/')
      expect(quiz).toContain('data-cta data-quiz-cta href="/skills/flexao-inclinada"')
      expect(quiz).toContain('"appHref":"/skills/muscle-up"')
      expect(quiz).not.toContain('https://jota-fit.web.app/skills/')
    })
  })

  test('com EXPLORER_PREVIA=1, todos os CTAs (hubs, 23 skills e teste) apontam para https://jota-fit.web.app/skills/<id>', async () => {
    const ctx = buildContext({ env: { EXPLORER_PREVIA: '1' } })
    expect(ctx.appSkillHref('parada-livre')).toBe('https://jota-fit.web.app/skills/parada-livre')
    expect(ctx.appSkillHref('muscle-up')).toBe('https://jota-fit.web.app/skills/muscle-up')

    await withTempDist(async (dir) => {
      const result = await buildExplorer({ distDir: dir, env: { EXPLORER_PREVIA: '1' } })
      expect(readPage(dir, '/calistenia/primeira-parada-de-mao/')).toContain(
        'data-cta href="https://jota-fit.web.app/skills/parada-livre"',
      )
      expect(readPage(dir, '/calistenia/primeiro-muscle-up/')).toContain(
        'data-cta href="https://jota-fit.web.app/skills/muscle-up"',
      )

      for (const page of result.pages.filter((p) => p.pageKey.startsWith('skill-'))) {
        const html = readPage(dir, page.path)
        expect(html, page.path).toMatch(/data-cta href="https:\/\/jota-fit\.web\.app\/skills\/[a-z0-9-]+"/)
        expect(html, page.path).not.toMatch(/data-cta href="\/skills\//)
      }

      const quiz = readPage(dir, '/calistenia/descubra-seu-degrau/')
      expect(quiz).toContain('data-cta data-quiz-cta href="https://jota-fit.web.app/skills/flexao-inclinada"')
      const dataMatch = quiz.match(/<script type="application\/json" data-quiz-data>([\s\S]*?)<\/script>/)
      const payload = JSON.parse(dataMatch[1])
      expect(payload.skills.length).toBeGreaterThan(20)
      for (const s of payload.skills) {
        expect(s.appHref).toBe(`https://jota-fit.web.app/skills/${s.id}`)
      }
    })
  })
})

describe('G4: teste de 1 minuto na prévia mostra link discreto para o hub da meta escolhida', () => {
  test('sem EXPLORER_PREVIA, o teste não inclui script nem marcação extra da prévia', async () => {
    await withTempDist(async (dir) => {
      const result = await buildExplorer({ distDir: dir, env: {} })
      const quiz = readPage(dir, '/calistenia/descubra-seu-degrau/')
      expect(quiz).not.toContain('data-quiz-hubs')
      expect(quiz).not.toContain('data-quiz-hub-link')
      expect(result.assets.scripts['quiz-previa']).toBeUndefined()
    })
  })

  test('com EXPLORER_PREVIA=1, o teste embute hubs de parada de mão e muscle up, carrega quiz-previa e liga os 13 guias do muscle up', async () => {
    await withTempDist(async (dir) => {
      const result = await buildExplorer({ distDir: dir, env: { EXPLORER_PREVIA: '1' } })
      const quiz = readPage(dir, '/calistenia/descubra-seu-degrau/')
      expect(result.assets.scripts['quiz-previa']).toMatch(/^\/calistenia\/assets\/quiz-previa-[a-f0-9]+\.js$/)
      expect(quiz).toContain(result.assets.scripts['quiz-previa'])
      expect(quiz).toContain('data-quiz-hub-link')

      const hubsMatch = quiz.match(/<script type="application\/json" data-quiz-hubs>([\s\S]*?)<\/script>/)
      expect(hubsMatch).toBeTruthy()
      const goalHubs = JSON.parse(hubsMatch[1])
      expect(resolveGoalHub(goalHubs, 'muscle-up')).toEqual({
        href: '/calistenia/primeiro-muscle-up/',
        label: 'Ver a escada do muscle up',
      })
      expect(resolveGoalHub(goalHubs, 'parada-de-mao')).toEqual({
        href: '/calistenia/primeira-parada-de-mao/',
        label: 'Ver a escada da parada de mão',
      })
      expect(resolveGoalHub(goalHubs, 'barra')).toBeNull()
      expect(resolveGoalHub(goalHubs, 'pistol')).toBeNull()

      const dataMatch = quiz.match(/<script type="application\/json" data-quiz-data>([\s\S]*?)<\/script>/)
      const payload = JSON.parse(dataMatch[1])
      const deadHang = payload.skills.find((s) => s.id === 'dead-hang')
      const muscleUp = payload.skills.find((s) => s.id === 'muscle-up')
      expect(deadHang.path).toBe('/calistenia/skill/pendurado-na-barra/')
      expect(muscleUp.path).toBe('/calistenia/skill/muscle-up/')
    })
  })
})

describe('G5: deploy-previa-explorer.sh e cartões OG novos só nas páginas da prévia', () => {
  test('deploy-previa-explorer.sh exporta EXPLORER_PREVIA=1 e medição desligada', () => {
    const script = readFileSync(resolve(ROOT, 'scripts/deploy-previa-explorer.sh'), 'utf8')
    expect(script).toMatch(/^export EXPLORER_PREVIA=1$/m)
    expect(script).toMatch(/^export EXPLORER_MEDICAO=desligada$/m)
  })

  test('todas as 16 páginas novas têm cartão OG em public/media/og/ e nenhum aparece em produção', async () => {
    const newOgKeys = [
      'hub-muscle-up',
      'trilha-puxar-na-vertical',
      'musculo-costas',
      ...Object.values(MUSCLE_UP_SLUGS).map((slug) => `skill-${slug}`),
    ]
    for (const key of newOgKeys) {
      expect(existsSync(resolve(ROOT, `public/media/og/${key}.jpg`)), key).toBe(true)
    }

    await withTempDist(async (dir) => {
      const prod = await buildExplorer({ distDir: dir, env: {} })
      for (const page of prod.pages) {
        const html = readPage(dir, page.path)
        for (const key of newOgKeys) {
          expect(html, `${page.path} não deve citar ${key}.jpg`).not.toContain(`/media/og/${key}.jpg`)
        }
      }

      const prev = await buildExplorer({ distDir: dir, env: { EXPLORER_PREVIA: '1' } })
      for (const key of newOgKeys) {
        const page = prev.pages.find((p) => p.pageKey === key)
        expect(page, key).toBeDefined()
        const html = readPage(dir, page.path)
        expect(html, key).toContain(`content="https://jota-fit.web.app/media/og/${key}.jpg"`)
      }
    })
  })
})
