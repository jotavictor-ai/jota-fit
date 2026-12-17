#!/usr/bin/env node
// Retrato dos termos de busca do Explorer no Google (Search Console, só leitura).
// Lê content/explorer/termos-busca.yaml e consulta o Search Console da propriedade https://jota-fit.web.app/
// com a conta de serviço do projeto (dona da propriedade por verificação de arquivo em public/).
//
// Uso: GOOGLE_APPLICATION_CREDENTIALS=<chave> node scripts/termos-busca.mjs [--dias 28] [--saida <pasta>]
// Saída: <pasta>/termos-AAAA-MM-DD.md (tabela em português) e .json (dados crus), padrão .agent-context/termos/.
// O Search Console só mostra dados com 2 a 3 dias de atraso e esconde consultas muito raras (privacidade).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { GoogleAuth } from 'google-auth-library'
import { parse } from 'yaml'

const ROOT = resolve(import.meta.dirname, '..')
const SITE = 'https://jota-fit.web.app/'
const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : fallback
}
const days = Number(arg('--dias', 28))
const outDir = resolve(arg('--saida', join(ROOT, '.agent-context/termos')))

// Comparação sem acento e sem caixa: "parada de mao" e "Parada de mão" são o mesmo termo.
export const normalize = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export function summarize(groups, rows) {
  const byQuery = new Map()
  for (const row of rows) {
    const [query, page] = row.keys
    const key = normalize(query)
    const item = byQuery.get(key) ?? { query, clicks: 0, impressions: 0, positionSum: 0, pages: new Set() }
    item.clicks += row.clicks
    item.impressions += row.impressions
    item.positionSum += row.position * row.impressions
    item.pages.add(new URL(page).pathname)
    byQuery.set(key, item)
  }
  const tracked = new Set()
  const result = groups.map((group) => ({
    grupo: group.grupo,
    paginas: group.paginas,
    termos: group.termos.map((term) => {
      const key = normalize(term)
      tracked.add(key)
      const hit = byQuery.get(key)
      if (!hit) return { termo: term, impressoes: 0, cliques: 0, posicao: null, paginaCerta: null, paginas: [] }
      const pages = [...hit.pages]
      return {
        termo: term,
        impressoes: hit.impressions,
        cliques: hit.clicks,
        posicao: hit.impressions ? Math.round((hit.positionSum / hit.impressions) * 10) / 10 : null,
        paginaCerta: pages.some((path) => group.paginas.some((prefix) => path.startsWith(prefix))),
        paginas: pages,
      }
    }),
  }))
  // Consultas que trouxeram o site e não estão na lista: ideia de termo novo.
  const outras = [...byQuery.entries()]
    .filter(([key, item]) => !tracked.has(key) && [...item.pages].some((path) => path.startsWith('/calistenia')))
    .map(([, item]) => ({ consulta: item.query, impressoes: item.impressions, cliques: item.clicks, paginas: [...item.pages] }))
    .sort((a, b) => b.impressoes - a.impressoes)
  return { grupos: result, outras }
}

function toMarkdown({ inicio, fim, totals, grupos, outras }) {
  const lines = [
    `# Termos de busca do mapa da calistenia: ${inicio} a ${fim}`,
    '',
    `Fonte: Search Console de ${SITE} (só páginas /calistenia). Atraso normal de 2 a 3 dias; consultas muito raras não aparecem.`,
    `Total do período em /calistenia: ${totals.impressions} vezes na busca, ${totals.clicks} cliques.`,
    '',
  ]
  const found = grupos.flatMap((group) => group.termos).filter((term) => term.impressoes > 0).length
  const total = grupos.flatMap((group) => group.termos).length
  lines.push(`Termos da lista que já aparecem: ${found} de ${total}.`, '')
  for (const group of grupos) {
    lines.push(`## ${group.grupo}`, '', '| Termo | Vezes na busca | Cliques | Posição média | Página certa? |', '|---|---|---|---|---|')
    for (const term of group.termos) {
      const certa = term.paginaCerta === null ? '-' : term.paginaCerta ? 'sim' : `não (${term.paginas.join(', ')})`
      lines.push(`| ${term.termo} | ${term.impressoes} | ${term.cliques} | ${term.posicao ?? '-'} | ${certa} |`)
    }
    lines.push('')
  }
  lines.push('## Buscas que trouxeram o site e não estão na lista', '')
  if (!outras.length) lines.push('Nenhuma ainda.')
  for (const item of outras.slice(0, 30)) lines.push(`- ${item.consulta}: ${item.impressoes} vezes, ${item.cliques} cliques (${item.paginas.join(', ')})`)
  return `${lines.join('\n')}\n`
}

async function main() {
  const { grupos } = parse(readFileSync(join(ROOT, 'content/explorer/termos-busca.yaml'), 'utf8'))
  const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/webmasters.readonly'] })
  const client = await auth.getClient()
  const day = (offset) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10)
  const fim = day(1)
  const inicio = day(days)
  const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`
  const filter = [{ filters: [{ dimension: 'page', operator: 'contains', expression: '/calistenia' }] }]
  const rows = []
  for (let startRow = 0; ; startRow += 25000) {
    const { data } = await client.request({ url, method: 'POST', data: { startDate: inicio, endDate: fim, dimensions: ['query', 'page'], dimensionFilterGroups: filter, rowLimit: 25000, startRow } })
    rows.push(...(data.rows ?? []))
    if (!data.rows || data.rows.length < 25000) break
  }
  const { data: total } = await client.request({ url, method: 'POST', data: { startDate: inicio, endDate: fim, dimensionFilterGroups: filter } })
  const totals = { impressions: total.rows?.[0]?.impressions ?? 0, clicks: total.rows?.[0]?.clicks ?? 0 }
  const summary = summarize(grupos, rows)
  mkdirSync(outDir, { recursive: true })
  const stamp = new Date().toISOString().slice(0, 10)
  writeFileSync(join(outDir, `termos-${stamp}.json`), JSON.stringify({ inicio, fim, totals, rows, ...summary }, null, 1))
  writeFileSync(join(outDir, `termos-${stamp}.md`), toMarkdown({ inicio, fim, totals, ...summary }))
  console.log(`${inicio} a ${fim}: ${rows.length} linhas, ${totals.impressions} impressões em /calistenia → ${join(outDir, `termos-${stamp}.md`)}`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    const message = error?.response?.data?.error?.message ?? error.message
    console.error(`Erro no Search Console: ${message}`)
    process.exit(1)
  })
}
