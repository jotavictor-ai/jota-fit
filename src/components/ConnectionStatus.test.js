import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { ConnectionBanner } from './ConnectionStatus'

const render = (props) => renderToStaticMarkup(createElement(ConnectionBanner, { onSync: () => {}, ...props }))

test('sem rede, anuncia quantas gravações ainda estão no aparelho', () => {
  const html = render({ online: false, queued: 2 })
  expect(html).toContain('Sem conexão')
  expect(html).toContain('2 alterações aguardando sincronização')
  expect(html).toContain('Sincronizar agora')
})

test('com rede e fila, oferece sincronização manual', () => {
  const html = render({ online: true, queued: 1 })
  expect(html).toContain('1 alteração aguardando sincronização')
  expect(html).toContain('Sincronizar agora')
})

test('sem fila e com rede, não ocupa espaço no app', () => {
  expect(render({ online: true, queued: 0 })).toBe('')
})
