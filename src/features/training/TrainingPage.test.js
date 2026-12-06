import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, test, vi } from 'vitest'
import { keys } from '@/features/students/queries'
import { TodayTraining } from '@/features/today/TodayTraining'
import { unavailableError } from '@/lib/reads'
import { TrainingPage } from './TrainingPage'
import { trainingKeys } from './queries'

vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: 'ana' } }) }))

test.each([TrainingPage, TodayTraining])('%s só oferece montar programa próprio depois de conhecer o vínculo', async (Tela) => {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  const render = () => renderToStaticMarkup(createElement(QueryClientProvider, { client },
    createElement(MemoryRouter, null, createElement(Tela, { today: '2026-12-06' }))))
  try {
    for (const key of [trainingKeys.active('ana'), trainingKeys.activeSession('ana'), trainingKeys.stats('ana')]) client.setQueryData(key, null)
    const pendente = render()
    expect(pendente).toContain('role="status"')
    expect(pendente).not.toContain('Montar meu treino')
    await client.prefetchQuery({ queryKey: keys.coaches('ana'), queryFn: () => Promise.reject(unavailableError()), retry: false })
    const falhou = render()
    expect(falhou).toContain('Tentar de novo')
    expect(falhou).not.toContain('Montar meu treino')
    client.setQueryData(keys.coaches('ana'), [])
    expect(render()).toContain('Montar meu treino')
  } finally {
    client.clear()
  }
})
