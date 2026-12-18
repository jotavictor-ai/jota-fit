import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import {
  LIMITES,
  PLANOS,
  RECURSOS,
  entitlementQueryOptions,
  liberado,
  resolverPlanoQuery,
  useAcesso,
  usePlano,
} from './acesso'
import { entitlementKey, getEntitlementPlan, normalizarPlano } from './store'

const authState = vi.hoisted(() => ({
  user: { uid: 'ana' },
}))

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => authState }))
vi.mock('./store', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getEntitlementPlan: vi.fn(),
  }
})

function renderHook(hook, client) {
  let result
  function Probe() {
    result = hook()
    return null
  }
  renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(Probe)))
  return result
}

beforeEach(() => {
  authState.user = { uid: 'ana' }
  vi.clearAllMocks()
})

describe('contrato de planos e limites', () => {
  test('mantém os planos, recursos e limites congelados', () => {
    expect(PLANOS).toEqual(['gratis', 'pro', 'equipe'])
    expect(RECURSOS['foto-ia']).toEqual(['pro', 'equipe'])
    expect(LIMITES).toEqual({
      turmasPorPersonalGratis: 1,
      pessoasPorTurmaGratis: 30,
      desafiosAtivosPorTurmaGratis: 1,
      fotosIaPorMesPro: 60,
    })
  })

  test('liberado libera qualquer recurso grátis e respeita os planos pagos', () => {
    expect(liberado('treino', 'gratis')).toBe(true)
    expect(liberado('feed', 'gratis')).toBe(true)
    expect(liberado(undefined, 'gratis')).toBe(true)

    expect(liberado('foto-ia', 'gratis')).toBe(false)
    expect(liberado('foto-ia', 'pro')).toBe(true)
    expect(liberado('foto-ia', 'equipe')).toBe(true)

    expect(liberado('turma-varias', 'pro')).toBe(false)
    expect(liberado('turma-varias', 'equipe')).toBe(true)
    expect(liberado('turma-grande', 'equipe')).toBe(true)
    expect(liberado('desafio-varios', 'equipe')).toBe(true)
  })

  test('normalizarPlano cai em gratis para valores ausentes ou inválidos', () => {
    expect(normalizarPlano('gratis')).toBe('gratis')
    expect(normalizarPlano('pro')).toBe('pro')
    expect(normalizarPlano('equipe')).toBe('equipe')
    expect(normalizarPlano(null)).toBe('gratis')
    expect(normalizarPlano('vip')).toBe('gratis')
  })
})

describe('useAcesso e usePlano com leitura de entitlements e cache', () => {
  test('documento ausente devolve gratis sem bloquear recursos antigos e reaproveita cache', async () => {
    getEntitlementPlan.mockResolvedValue('gratis')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    try {
      await client.fetchQuery(entitlementQueryOptions(client, 'ana'))
      expect(renderHook(() => useAcesso('foto-ia'), client)).toEqual({ permitido: false, plano: 'gratis', carregando: false })
      expect(renderHook(() => useAcesso('treino'), client)).toEqual({ permitido: true, plano: 'gratis', carregando: false })
      // Segunda leitura usa o cache dentro de staleTime sem reler o Firestore.
      await client.ensureQueryData(entitlementQueryOptions(client, 'ana'))
      expect(getEntitlementPlan).toHaveBeenCalledTimes(1)
    } finally {
      client.clear()
    }
  })

  test('plano pro libera foto-ia e bloqueia recursos exclusivos de equipe', async () => {
    getEntitlementPlan.mockResolvedValue('pro')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    try {
      await client.fetchQuery(entitlementQueryOptions(client, 'ana'))
      expect(renderHook(() => useAcesso('foto-ia'), client)).toEqual({ permitido: true, plano: 'pro', carregando: false })
      expect(renderHook(() => useAcesso('turma-varias'), client)).toEqual({ permitido: false, plano: 'pro', carregando: false })
    } finally {
      client.clear()
    }
  })

  test('plano equipe libera todos os recursos pagos', async () => {
    getEntitlementPlan.mockResolvedValue('equipe')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    try {
      await client.fetchQuery(entitlementQueryOptions(client, 'ana'))
      expect(renderHook(() => useAcesso('foto-ia'), client)).toEqual({ permitido: true, plano: 'equipe', carregando: false })
      expect(renderHook(() => useAcesso('turma-grande'), client)).toEqual({ permitido: true, plano: 'equipe', carregando: false })
    } finally {
      client.clear()
    }
  })

  test('atualização vinda do servidor via onServer atualiza o cache do plano', async () => {
    getEntitlementPlan.mockImplementation((_uid, onServer) => {
      onServer?.('pro')
      return Promise.resolve('gratis')
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    try {
      await client.fetchQuery(entitlementQueryOptions(client, 'ana'))
      client.setQueryData(entitlementKey('ana'), 'pro')
      expect(renderHook(() => usePlano(), client).plano).toBe('pro')
    } finally {
      client.clear()
    }
  })

  test('falha na leitura nunca bloqueia recursos antigos e expõe erro para recursos pagos', async () => {
    const erroRede = Object.assign(new Error('offline'), { code: 'unavailable' })
    getEntitlementPlan.mockRejectedValue(erroRede)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    try {
      const options = entitlementQueryOptions(client, 'ana')
      expect(options.retry(0, erroRede)).toBe(false)
      expect(options.retry(0, { code: 'internal' })).toBe(true)
      expect(options.retry(1, { code: 'internal' })).toBe(false)
      await expect(client.fetchQuery(options)).rejects.toThrow('offline')
      const state = client.getQueryState(entitlementKey('ana'))
      expect(state.status).toBe('error')

      const resolvido = resolverPlanoQuery('ana', {
        data: state.data,
        isPending: false,
        isError: true,
        error: state.error,
        refetch: () => {},
      })
      expect(resolvido.plano).toBe('gratis')
      expect(resolvido.carregando).toBe(false)
      expect(resolvido.erro).toBe(erroRede)
      expect(liberado('treino', resolvido.plano)).toBe(true)
      expect(liberado('foto-ia', resolvido.plano)).toBe(false)
    } finally {
      client.clear()
    }
  })

  test('enquanto carrega, não trava recursos antigos e devolve carregando true', () => {
    const client = new QueryClient()
    try {
      expect(renderHook(() => useAcesso('treino'), client)).toEqual({ permitido: true, plano: 'gratis', carregando: true })
      expect(renderHook(() => useAcesso('foto-ia'), client)).toEqual({ permitido: false, plano: 'gratis', carregando: true })
    } finally {
      client.clear()
    }
  })

  test('sem usuário autenticado, devolve gratis e carregando false', () => {
    authState.user = null
    const client = new QueryClient()
    try {
      expect(renderHook(() => useAcesso('foto-ia'), client)).toEqual({ permitido: false, plano: 'gratis', carregando: false })
    } finally {
      client.clear()
    }
  })
})
