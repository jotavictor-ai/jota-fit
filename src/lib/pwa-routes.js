// Navegações que o service worker deixa ir direto para a rede, sem responder com o app (index.html do cache).
// /__/ é o espaço reservado do Firebase Hosting: o login do Google roda no próprio domínio em /__/auth/handler e
// /__/auth/iframe (fase 9) e a config fica em /__/firebase/init.json. /api/ são rotas de servidor.
// /calistenia são as páginas públicas estáticas do Explorer (nunca atendidas pelo fallback SPA do app).
// Usado no vite.config.js e conferido no build por scripts/check-build.mjs.
export const SW_NAVIGATE_DENYLIST = [/^\/__\//, /^\/api\//, /^\/calistenia(?:\/|\?|$)/]

// `path` como o Workbox compara: caminho + query.
export function swServesAppAt(path) {
  return !SW_NAVIGATE_DENYLIST.some((pattern) => pattern.test(path))
}
