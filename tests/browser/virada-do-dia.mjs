import assert from 'node:assert/strict'
import { URL } from 'node:url'

// Recebe uma página autenticada da aluna do seed, com o fuso America/Fortaleza.
export async function verificarVirada(page, registrar = async () => {}) {
  await page.clock.install({ time: new Date('2026-12-07T02:59:00Z') })
  await page.goto(new URL('/', page.url()).href)
  await page.getByText('Domingo, 6 de dezembro', { exact: true }).waitFor()
  const segunda = page.getByRole('list', { name: 'Dias desta semana' }).getByRole('listitem').first()
  await segunda.waitFor()
  assert.equal(await segunda.getByText('30', { exact: true }).count(), 1)
  await page.clock.fastForward(70_000)
  await registrar(page)
  assert.equal(await page.getByText('Segunda-feira, 7 de dezembro', { exact: true }).count(), 1, 'Data do cabeçalho após a meia-noite')
  assert.equal(await segunda.getByText('7', { exact: true }).count(), 1, 'Primeiro dia da nova semana')
}
