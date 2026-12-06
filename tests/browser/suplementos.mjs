/* global window, requestAnimationFrame */
import assert from 'node:assert/strict'
import { URL } from 'node:url'

// Usa um item "teste" do seed e recusa somente a gravação da ação em teste.
export async function verificarSuplemento(page, acao, registrar = async () => {}) {
  const adaptadores = { cadastrar: 'createSupplementDoc', editar: 'updateSupplementDoc', pausar: 'setSupplementActiveDoc', excluir: 'deleteSupplementDoc' }
  await page.route((url) => url.pathname === '/src/lib/supplements/store.js', async (route) => {
    const response = await route.fetch()
    const original = await response.text()
    const inicio = new RegExp('export function ' + adaptadores[acao] + '\\([^)]*\\)\\s*\\{')
    assert.ok(inicio.test(original))
    const body = original.replace(inicio, (assinatura) => assinatura +
      "\nreturn new Promise((_, rejeitar) => setTimeout(() => { window.__recusa = true; rejeitar(Object.assign(new Error('Recusa de teste'), { code: 'permission-denied' })); }, 900));\n")
    await route.fulfill({ response, body })
  })
  const novo = acao === 'cadastrar'
  await page.goto(new URL(novo ? '/suplementos?novo=1' : '/suplementos/teste', page.url()).href)
  if (!novo) await page.getByRole('button', { name: 'Editar', exact: true }).click()
  const folha = page.getByRole('dialog')
  const nome = folha.getByLabel('Nome', { exact: true })
  await nome.fill('Nome de teste')
  const botao = { cadastrar: 'Cadastrar', editar: 'Salvar', pausar: 'Pausar', excluir: 'Excluir' }
  await folha.getByRole('button', { name: botao[acao], exact: true }).click()
  if (acao === 'excluir') await folha.getByRole('button', { name: 'Excluir', exact: true }).click()
  await page.waitForFunction(() => window.__recusa)
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await registrar(page)
  assert.equal(await folha.isVisible(), true, 'A recusa deve preservar a folha de ' + acao)
  assert.equal(await folha.getByRole('alert').isVisible(), true, 'A recusa deve ser explicada')
  assert.equal(await nome.inputValue(), 'Nome de teste')
}
