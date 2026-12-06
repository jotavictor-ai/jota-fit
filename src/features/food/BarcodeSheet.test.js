import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { BarcodeSheet } from './BarcodeSheet'

test('prévia do leitor de código de barras tem nome acessível', () => {
  const html = renderToStaticMarkup(createElement(BarcodeSheet, { open: true }))
  expect(html.match(/<video\b[^>]*>/)?.[0]).toContain('aria-label="Prévia da câmera para ler o código de barras"')
})
