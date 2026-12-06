import { readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { expect, test } from 'vitest'

const { hosting } = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'))

function cabecalhosDo(caminho) {
  const resultado = {}
  for (const { source, headers } of hosting.headers) {
    const exclusao = source.startsWith('!')
    const padrao = exclusao ? source.slice(1) : source
    if (posix.matchesGlob(caminho, padrao) === exclusao) continue
    for (const { key, value } of headers) resultado[key.toLowerCase()] = value
  }
  return resultado
}

test.each(['/', '/entrar/link', '/convite/exemplo', '/comida/adicionar', '/sw.js'])(
  'o Hosting protege a resposta de %s e permite os recursos locais do app', (caminho) => {
    const headers = cabecalhosDo(caminho)
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['referrer-policy']).toBe('strict-origin')
    expect(headers['permissions-policy']?.split(/,\s*/)).toEqual(expect.arrayContaining(['camera=(self)', 'microphone=()', 'geolocation=()']))
    const csp = headers['content-security-policy']?.split(/;\s*/)
    expect(csp).toEqual(expect.arrayContaining([
      "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "script-src-attr 'none'",
      "font-src 'self'", "media-src 'self' blob:", "worker-src 'self'", "manifest-src 'self'",
    ]))
  },
)

test('os auxiliares do Firebase e as rotas da API ficam fora da política de páginas', () => {
  for (const caminho of ['/__/auth/iframe', '/__/auth/handler', '/__/firebase/init.json', '/api/exemplo']) {
    expect(cabecalhosDo(caminho)).not.toHaveProperty('content-security-policy')
  }
})
