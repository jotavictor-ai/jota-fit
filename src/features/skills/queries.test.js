import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, test, vi } from 'vitest'
import { keys } from '@/features/students/queries'
import { unavailableError } from '@/lib/reads'
import { indexCatalog } from '@/lib/skills/catalog'
import { skillKeys, useOwnSkills } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' } }) }))

const catalog = indexCatalog(JSON.parse(readFileSync(new URL('../../../public/catalog/skills.v1.json', import.meta.url))))
const skill = (achievedAt) => ({ status: 'conquistada', achievedAt })
const skills = { 'dead-hang': skill('2026-09-30'), 'remada-australiana': skill('2026-10-01') }
afterEach(() => vi.unstubAllGlobals())

async function consultar(lerVinculos, salvo = null) {
  vi.stubGlobal('localStorage', { getItem: (chave) => chave === 'jotafit:skills-personal:ana' ? JSON.stringify(salvo) : null })
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  let resultado
  function Mapa() {
    resultado = useOwnSkills()
    return null
  }
  try {
    client.setQueryData(skillKeys.catalog, catalog)
    client.setQueryData(skillKeys.progress('ana'), { skills })
    await client.prefetchQuery({ queryKey: keys.coaches('ana'), queryFn: lerVinculos, retry: false })
    renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(Mapa)))
    return resultado
  } finally {
    client.clear()
  }
}

test('vínculo desconhecido não confirma conquista nem calcula XP de aluno avulso', async () => {
  const resultado = await consultar(() => Promise.reject(unavailableError()))
  expect(resultado.view).toBeNull()
  expect(resultado.error?.code).toBe('unavailable')
})

test('sem rede, o vínculo conhecido mantém o XP anterior e a conquista do dia do vínculo pendente', async () => {
  const resultado = await consultar(() => Promise.reject(unavailableError()), { coachSince: '2026-10-01', coachName: 'João' })
  expect(resultado.view.summary).toMatchObject({ xp: 10, pendingXp: 20 })
})

test('ausência confirmada de personal libera o XP mesmo com vínculo antigo no aparelho', async () => {
  const resultado = await consultar(() => [], { coachSince: '2026-10-01', coachName: 'João' })
  expect(resultado.view.summary).toMatchObject({ xp: 30, pendingXp: 0 })
})
