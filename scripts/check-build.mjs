#!/usr/bin/env node
// Confere o build antes de publicar (scripts/deploy-hosting.sh roda depois do `npm run build`).
// Desde a fase 9 o login do Google roda no próprio domínio, em /__/auth/handler e /__/auth/iframe: se o service
// worker responder ali com o app (index.html do cache), o login quebra. Confere que:
// - a rota de navegação do service worker recusa /__/ e /api/ (os mesmos padrões de src/lib/pwa-routes.js);
// - nada em /__/ entra no precache, e o index.html (fallback offline das telas) entra.
// O rewrite "**" do firebase.json não alcança /__/: o Hosting atende o espaço reservado antes de qualquer
// redirect, arquivo ou rewrite (https://firebase.google.com/docs/hosting/full-config#hosting_priority_order).
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { SW_NAVIGATE_DENYLIST, swServesAppAt } from '../src/lib/pwa-routes.js'
import { loadSite } from './explorer/context.mjs'
import { hostingHasExplorerNoindex } from './explorer/seo.mjs'

const swPath = fileURLToPath(new URL('../dist/sw.js', import.meta.url))
const dist = new URL('../dist/', import.meta.url)
const problems = []

if (!existsSync(swPath)) {
  console.error('dist/sw.js não existe: rode `npm run build` antes.')
  process.exit(1)
}
const sw = readFileSync(swPath, 'utf8')

const denylist = sw.match(/NavigationRoute\([^)]*\("\/index\.html"\),\{denylist:\[([^\]]*)\]/)?.[1]
if (denylist == null) problems.push('o service worker não tem a rota de navegação com denylist (navigateFallbackDenylist)')
else {
  for (const pattern of SW_NAVIGATE_DENYLIST) {
    if (!denylist.includes(String(pattern))) problems.push(`o service worker não recusa ${pattern} na navegação`)
  }
}

for (const path of ['/__/auth/handler', '/__/auth/iframe', '/__/firebase/init.json', '/calistenia', '/calistenia/', '/calistenia/skill/parada-de-mao-livre/']) {
  if (swServesAppAt(path)) problems.push(`${path} seria respondido com o app`)
}
for (const path of ['/', '/entrar', '/convite/abc', '/skills/parada-livre']) {
  if (!swServesAppAt(path)) problems.push(`${path} ficaria sem o app offline`)
}

const precached = [...sw.matchAll(/\burl:"([^"]+)"/g)].map((match) => match[1])
if (!precached.includes('index.html')) problems.push('index.html fora do precache (as telas não abririam offline)')
for (const url of precached.filter((item) => item.replace(/^\//, '').startsWith('__/'))) problems.push(`${url} no precache`)
for (const nome of ['exercises', 'skills', 'foods']) {
  if (!precached.includes(`catalog/${nome}.v1.json`)) problems.push(`catálogo ${nome} fora do precache`)
}
if (precached.some(url => /^\/?media\//.test(url) || /\.mp4$/i.test(url))) problems.push('mídia no precache')
if (precached.some(url => /^\/?calistenia\//.test(url))) problems.push('Explorer (/calistenia) entrou no precache do service worker')

// Explorer: páginas públicas existem em dist/calistenia/ e nunca colidem com dist/skills/.
if (!existsSync(new URL('calistenia/index.html', dist))) problems.push('dist/calistenia/index.html não foi gerado')
if (!existsSync(new URL('calistenia/sitemap.xml', dist))) problems.push('dist/calistenia/sitemap.xml não foi gerado')
if (existsSync(new URL('skills', dist))) problems.push('arquivo gerado sob dist/skills (colidiria com a rota do app)')

const site = loadSite()
const firebaseConfig = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'))
const hasNoindex = hostingHasExplorerNoindex(firebaseConfig.hosting)
if (site.indexable === true && hasNoindex) problems.push('site.yaml está indexable: true, mas firebase.json ainda envia X-Robots-Tag noindex em /calistenia')
if (site.indexable !== true && !hasNoindex) problems.push('site.yaml está indexable: false, mas firebase.json está sem X-Robots-Tag noindex em /calistenia')

// Conta cada arquivo uma vez por tela. Os imports dinâmicos das demais rotas ficam fora da soma.
try {
  const orcamento = JSON.parse(readFileSync(new URL('./orcamento-js.json', import.meta.url), 'utf8'))
  const manifesto = JSON.parse(readFileSync(new URL('.vite/manifest.json', dist), 'utf8'))
  const tamanhos = new Map()
  function medir(modulos) {
    const arquivos = new Set()
    function incluir(chave) {
      const parte = manifesto[chave]
      if (!parte) throw new Error(`módulo ausente do manifesto: ${chave}`)
      if (arquivos.has(parte.file)) return
      arquivos.add(parte.file)
      for (const dependencia of parte.imports ?? []) incluir(dependencia)
    }
    incluir('index.html')
    for (const nome of modulos) {
      const partes = Object.entries(manifesto).filter(([, parte]) => parte.name === nome)
      if (partes.length !== 1) throw new Error(`esperava um módulo ${nome} no manifesto, encontrei ${partes.length}`)
      incluir(partes[0][0])
    }
    let total = 0
    for (const arquivo of arquivos) {
      if (!tamanhos.has(arquivo)) tamanhos.set(arquivo, gzipSync(readFileSync(new URL(arquivo, dist))).length)
      total += tamanhos.get(arquivo)
    }
    return total
  }
  function conferir(nome, modulos, limite) {
    if (!Number.isSafeInteger(limite) || limite <= 0) throw new Error(`limite inválido para ${nome}`)
    const bytes = medir(modulos)
    const linha = `${nome} usa ${bytes} B gzip (limite de ${limite} B)`
    if (bytes > limite) problems.push(linha)
    else console.log(linha)
  }
  conferir('Entrada', [], orcamento.limiteEntradaBytes)
  for (const tela of orcamento.telas) conferir(tela.nome, [...orcamento.comuns, ...tela.modulos], tela.limiteBytes)
} catch (erro) {
  problems.push(`não foi possível conferir o orçamento de JS: ${erro.message}`)
}

if (problems.length) {
  console.error(`Build não pode ser publicado:\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log(`Build ok: /__/auth/* e /__/firebase/* vão para a rede (denylist ${SW_NAVIGATE_DENYLIST.join(' ')}); ${precached.length} arquivos no precache.`)
