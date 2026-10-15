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
import { SW_NAVIGATE_DENYLIST, swServesAppAt } from '../src/lib/pwa-routes.js'

const swPath = fileURLToPath(new URL('../dist/sw.js', import.meta.url))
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

for (const path of ['/__/auth/handler', '/__/auth/iframe', '/__/firebase/init.json']) {
  if (swServesAppAt(path)) problems.push(`${path} seria respondido com o app`)
}
for (const path of ['/', '/entrar', '/convite/abc']) {
  if (!swServesAppAt(path)) problems.push(`${path} ficaria sem o app offline`)
}

const precached = [...sw.matchAll(/\burl:"([^"]+)"/g)].map((match) => match[1])
if (!precached.includes('index.html')) problems.push('index.html fora do precache (as telas não abririam offline)')
for (const url of precached.filter((item) => item.replace(/^\//, '').startsWith('__/'))) problems.push(`${url} no precache`)

if (problems.length) {
  console.error(`Build não pode ser publicado:\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log(`Build ok: /__/auth/* e /__/firebase/* vão para a rede (denylist ${SW_NAVIGATE_DENYLIST.join(' ')}); ${precached.length} arquivos no precache.`)
